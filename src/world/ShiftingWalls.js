// ============================================================
// ECHO DUNGEON — ShiftingWalls
// Wall segments inside rooms that rise and sink over time.
// Every rise is validated with a flood fill so the floor always
// stays solvable. The TileMap memory is NOT updated, so the
// player's remembered map becomes wrong — by design.
// ============================================================
import { CONFIG } from '../config.js';
import { TILE }   from './DungeonGenerator.js';

const TS = CONFIG.TILE_SIZE;

export class ShiftingWalls {
  constructor(dungeon, { segments = 6, interval = 9000 } = {}) {
    this.dungeon  = dungeon;
    this.interval = interval;
    this._timer   = interval * 0.6;
    this.segments = [];
    this.shiftCount = 0;
    this._pickSegments(segments);
  }

  _pickSegments(count) {
    const d = this.dungeon;
    const rooms = d.rooms.filter(r => r !== d.spawnRoom && r.w >= 6 && r.h >= 6);
    let guard = 0;
    while (this.segments.length < count && guard++ < count * 20 && rooms.length) {
      const r = rooms[Math.floor(Math.random() * rooms.length)];
      const horiz = Math.random() < 0.5;
      const len = 2 + Math.floor(Math.random() * 2);
      const tx = r.x + 2 + Math.floor(Math.random() * Math.max(1, r.w - 4 - (horiz ? len : 0)));
      const ty = r.y + 2 + Math.floor(Math.random() * Math.max(1, r.h - 4 - (horiz ? 0 : len)));
      const tiles = [];
      let ok = true;
      for (let i = 0; i < len; i++) {
        const x = tx + (horiz ? i : 0), y = ty + (horiz ? 0 : i);
        if (d.getTile(x, y) !== TILE.FLOOR) { ok = false; break; }
        if (this._isClaimed(x, y)) { ok = false; break; }
        tiles.push({ tx: x, ty: y });
      }
      if (ok && tiles.length) this.segments.push({ tiles, raised: false });
    }
    // Start with roughly half raised (where valid)
    for (const s of this.segments) if (Math.random() < 0.5) this._tryRaise(s, null, []);
  }

  _isClaimed(x, y) {
    return this.segments.some(s => s.tiles.some(t => Math.abs(t.tx - x) <= 1 && Math.abs(t.ty - y) <= 1));
  }

  /**
   * @returns {Array} list of segments that changed this frame
   */
  update(dt, player, entities) {
    this._timer += dt;
    if (this._timer < this.interval) return null;
    this._timer = 0;
    const changed = [];
    for (const s of this.segments) {
      if (Math.random() > 0.45) continue;
      if (s.raised) {
        this._lower(s);
        changed.push(s);
      } else if (this._tryRaise(s, player, entities)) {
        changed.push(s);
      }
    }
    if (changed.length) this.shiftCount++;
    return changed.length ? changed : null;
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
