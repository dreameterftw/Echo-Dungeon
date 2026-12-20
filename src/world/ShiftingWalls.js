// ============================================================
// ECHO DUNGEON — ShiftingWalls
// Wall segments in rooms AND corridors that rise and sink.
// Each shift is announced ~0.9s ahead (rumble + dust), then
// applied. Every rise is validated with a flood fill so the
// floor always stays solvable. The TileMap memory is NOT
// updated, so the player's remembered map becomes wrong.
// ============================================================
import { CONFIG } from '../config.js';
import { TILE }   from './DungeonGenerator.js';

const TS = CONFIG.TILE_SIZE;
export const SHIFT_WARNING_MS = 900;

export class ShiftingWalls {
  /**
   * @param {object} opts { segments, interval, excludeRooms, toggleChance }
   */
  constructor(dungeon, { segments = 10, interval = 8000, excludeRooms = [], toggleChance = 0.6 } = {}) {
    this.dungeon  = dungeon;
    this.interval = interval;
    this.toggleChance = toggleChance;
    this.speedMult = 1;            // >1 = faster (collapse)
    this._exclude = new Set([dungeon.spawnRoom, ...excludeRooms].filter(Boolean));
    this._timer   = interval * 0.5;
    this._planned = null;          // segments chosen for the next shift
    this.segments = [];
    this.shiftCount = 0;
    this._pickRoomSegments(Math.ceil(segments * 0.55));
    this._pickCorridorSegments(segments - this.segments.length);
    // Start with roughly half raised (where valid)
    for (const s of this.segments) if (Math.random() < 0.5) this._tryRaise(s, null, []);
  }

  _inExcluded(x, y) {
    for (const r of this._exclude) {
      if (x >= r.x - 1 && x <= r.x + r.w && y >= r.y - 1 && y <= r.y + r.h) return true;
    }
    return false;
  }

  _pickRoomSegments(count) {
    const d = this.dungeon;
    const rooms = d.rooms.filter(r => !this._exclude.has(r) && r.w >= 6 && r.h >= 6);
    let guard = 0;
    const target = this.segments.length + count;
    while (this.segments.length < target && guard++ < count * 25 && rooms.length) {
      const r = rooms[Math.floor(Math.random() * rooms.length)];
      const horiz = Math.random() < 0.5;
      const len = 2 + Math.floor(Math.random() * 3);
      const tx = r.x + 1 + Math.floor(Math.random() * Math.max(1, r.w - 2 - (horiz ? len : 0)));
      const ty = r.y + 1 + Math.floor(Math.random() * Math.max(1, r.h - 2 - (horiz ? 0 : len)));
      const tiles = [];
      let ok = true;
      for (let i = 0; i < len; i++) {
        const x = tx + (horiz ? i : 0), y = ty + (horiz ? 0 : i);
        if (d.getTile(x, y) !== TILE.FLOOR || this._isClaimed(x, y)) { ok = false; break; }
        tiles.push({ tx: x, ty: y });
      }
      if (ok && tiles.length) this.segments.push({ tiles, raised: false, kind: 'room' });
    }
  }

  /** Corridor gates: a full-width plug across a corridor */
  _pickCorridorSegments(count) {
    const d = this.dungeon;
    if (count <= 0) return;
    const cand = [];
    for (let y = 2; y < d.mapH - 2; y++) {
      for (let x = 2; x < d.mapW - 2; x++) {
        if (d.getTile(x, y) !== TILE.FLOOR || d.roomAt(x, y) || this._inExcluded(x, y)) continue;
        cand.push({ x, y });
      }
    }
    for (let i = cand.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cand[i], cand[j]] = [cand[j], cand[i]];
    }
    const target = this.segments.length + count;
    for (const c of cand) {
      if (this.segments.length >= target) break;
      for (const horiz of [true, false]) {
        const run = this._runAcross(c.x, c.y, horiz);
        if (run && !run.some(t => this._isClaimed(t.tx, t.ty))) {
          this.segments.push({ tiles: run, raised: false, kind: 'corridor' });
          break;
        }
      }
    }
  }

  /** Floor run through (x,y) bounded by walls on both ends, length 1..4, not touching rooms */
  _runAcross(x, y, horiz) {
    const d = this.dungeon;
    const dx = horiz ? 1 : 0, dy = horiz ? 0 : 1;
    let sx = x, sy = y;
    while (d.getTile(sx - dx, sy - dy) === TILE.FLOOR) {
      sx -= dx; sy -= dy;
      if (Math.abs(sx - x) + Math.abs(sy - y) > 4) return null;
    }
    if (d.getTile(sx - dx, sy - dy) !== TILE.WALL) return null;
    const tiles = [];
    let cx = sx, cy = sy;
    while (d.getTile(cx, cy) === TILE.FLOOR) {
      if (d.roomAt(cx, cy) || this._inExcluded(cx, cy)) return null;
      tiles.push({ tx: cx, ty: cy });
      cx += dx; cy += dy;
      if (tiles.length > 4) return null;
    }
    if (d.getTile(cx, cy) !== TILE.WALL) return null;
    // The plug must sit in a straight stretch: open along the other axis on both sides
    const ox = horiz ? 0 : 1, oy = horiz ? 1 : 0;
    for (const t of tiles) {
      if (d.getTile(t.tx + ox, t.ty + oy) !== TILE.FLOOR || d.getTile(t.tx - ox, t.ty - oy) !== TILE.FLOOR) return null;
    }
    return tiles;
  }

  _isClaimed(x, y) {
    return this.segments.some(s => s.tiles.some(t => Math.abs(t.tx - x) <= 1 && Math.abs(t.ty - y) <= 1));
  }

  /** Is a tile part of a segment that is about to move? (for warning visuals) */
  get planned() { return this._planned; }

  /**
   * @returns null | { type: 'warn', segments } | { type: 'shift', segments }
   */
  update(dt, player, entities) {
    this._timer += dt * this.speedMult;
    const interval = this.interval;
    if (!this._planned && this._timer >= interval - SHIFT_WARNING_MS * this.speedMult) {
      this._planned = this.segments.filter(() => Math.random() < this.toggleChance);
      if (this._planned.length) return { type: 'warn', segments: this._planned };
    }
    if (this._timer < interval) return null;
    this._timer = 0;
    const plan = this._planned || [];
    this._planned = null;
    const changed = [];
    for (const s of plan) {
      if (s.raised) {
        this._lower(s);
        changed.push(s);
      } else if (this._tryRaise(s, player, entities)) {
        changed.push(s);
      }
    }
    if (changed.length) this.shiftCount++;
    return changed.length ? { type: 'shift', segments: changed } : null;
  }

  _lower(s) {
    for (const t of s.tiles) this.dungeon.setTile(t.tx, t.ty, TILE.FLOOR);
    s.raised = false;
  }

  _tryRaise(s, player, entities) {
    const d = this.dungeon;
    // Don't crush anyone
    const occupied = (e) => s.tiles.some(t =>
      Math.abs(e.x - (t.tx * TS + TS / 2)) < TS && Math.abs(e.y - (t.ty * TS + TS / 2)) < TS);
    if (player && occupied(player)) return false;
    for (const e of entities) if (e.alive !== false && occupied(e)) return false;
    for (const t of s.tiles) if (d.getTile(t.tx, t.ty) !== TILE.FLOOR) return false;

    for (const t of s.tiles) d.setTile(t.tx, t.ty, TILE.WALL);
    const px = player ? Math.floor(player.x / TS) : null;
    const py = player ? Math.floor(player.y / TS) : null;
    if (!d.validate(px, py)) {
      for (const t of s.tiles) d.setTile(t.tx, t.ty, TILE.FLOOR);
      return false;
    }
    s.raised = true;
    return true;
  }
}
