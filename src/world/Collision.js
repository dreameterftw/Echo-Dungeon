// ============================================================
// ECHO DUNGEON — Collision
// AABB tile collision with sliding
// ============================================================
import { CONFIG } from '../config.js';
import { TILE }   from './DungeonGenerator.js';

const TS = CONFIG.TILE_SIZE;

export class Collision {
  constructor(dungeon) {
    this.dungeon = dungeon;
  }

  /** Is world position (wx, wy) inside a solid tile? */
  isSolid(wx, wy) {
    const tx = Math.floor(wx / TS);
    const ty = Math.floor(wy / TS);
    return this._tileSolid(this.dungeon.getTile(tx, ty));
  }

  _tileSolid(tile) {
    return tile === TILE.WALL || tile === TILE.DOOR;
  }

  /**
   * Move a rectangular entity from (x,y) by (dx,dy).
   * Returns new { x, y } with collision resolved.
   * halfW / halfH are half-extents of the entity.
   */
  move(x, y, dx, dy, halfW, halfH, doors = new Set()) {
    // Try moving horizontally first, then vertically
    let nx = x + dx;
    let ny = y + dy;

    if (!this._rectSolid(nx, y, halfW, halfH, doors)) {
      x = nx;
    }
    if (!this._rectSolid(x, ny, halfW, halfH, doors)) {
      y = ny;
    }

    // Clamp to map bounds
    const minX = halfW + 1;
    const minY = halfH + 1;
    const maxX = this.dungeon.mapW * TS - halfW - 1;
    const maxY = this.dungeon.mapH * TS - halfH - 1;
    x = Math.max(minX, Math.min(maxX, x));
    y = Math.max(minY, Math.min(maxY, y));

    return { x, y };
  }

  _rectSolid(cx, cy, hw, hh, doors) {
    // Check the four corners of the AABB
    const checks = [
      { x: cx - hw + 1, y: cy - hh + 1 },
      { x: cx + hw - 1, y: cy - hh + 1 },
      { x: cx - hw + 1, y: cy + hh - 1 },
      { x: cx + hw - 1, y: cy + hh - 1 },
    ];

    for (const p of checks) {
      const tx = Math.floor(p.x / TS);
      const ty = Math.floor(p.y / TS);
      const tile = this.dungeon.getTile(tx, ty);
      if (tile === TILE.WALL) return true;
      if (tile === TILE.DOOR && !doors.has(`${tx},${ty}`)) return true;
    }
    return false;
  }

  /** Check if a point can interact with a tile */
  getInteractableTile(wx, wy, range = TS * 1.5) {
    const cx = Math.floor(wx / TS);
    const cy = Math.floor(wy / TS);
    let best = null, bestDist = Infinity;

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        const tile = this.dungeon.getTile(tx, ty);
        if (tile === TILE.EXIT || tile === TILE.DOOR || tile === TILE.KEY ||
            tile === TILE.CRYSTAL || tile === TILE.CHEST || tile === TILE.SWITCH ||
            tile === TILE.KEY_PART || tile === TILE.GEM) {
          const tileCx = (tx + 0.5) * TS;
          const tileCy = (ty + 0.5) * TS;
          const dist = Math.hypot(wx - tileCx, wy - tileCy);
          if (dist <= range && dist < bestDist) {
            bestDist = dist;
            best = { tx, ty, tile };
          }
        }
      }
    }
    return best;
  }

  /** Raycast: returns first solid tile hit from (ox,oy) in direction (ndx,ndy) up to maxDist */
  raycast(ox, oy, ndx, ndy, maxDist) {
    const step = TS * 0.4;
    for (let d = 0; d < maxDist; d += step) {
      const wx = ox + ndx * d;
      const wy = oy + ndy * d;
      const tx = Math.floor(wx / TS);
      const ty = Math.floor(wy / TS);
      const tile = this.dungeon.getTile(tx, ty);
      if (this._tileSolid(tile)) {
        return { tx, ty, tile, dist: d };
      }
    }
    return null;
  }

  /**
   * BFS path on the tile grid (8-way without corner cutting).
   * Returns array of world-space waypoints (tile centres), [] if already there,
   * or null if unreachable / search budget exceeded.
   */
  findPath(sx, sy, gx, gy, maxNodes = 2500) {
    const d = this.dungeon;
    const w = d.mapW, h = d.mapH;
    const stx = Math.floor(sx / TS), sty = Math.floor(sy / TS);
    let gtx = Math.floor(gx / TS), gty = Math.floor(gy / TS);
    if (stx === gtx && sty === gty) return [];

    const passable = (x, y) => {
      const t = d.getTile(x, y);
      return t !== TILE.WALL && t !== TILE.DOOR;
    };
    if (!passable(gtx, gty)) return null;

    if (!this._prev || this._prev.length !== w * h) {
      this._prev  = new Int32Array(w * h);
      this._queue = new Int32Array(w * h);
    }
    const prev = this._prev.fill(-1);
    const queue = this._queue;
    let head = 0, tail = 0;
    const start = sty * w + stx, goal = gty * w + gtx;
    prev[start] = start;
    queue[tail++] = start;
    const DX = [1, -1, 0, 0, 1, 1, -1, -1];
    const DY = [0, 0, 1, -1, 1, -1, 1, -1];

    while (head < tail && tail < maxNodes) {
      const i = queue[head++];
      if (i === goal) break;
      const x = i % w, y = (i / w) | 0;
      for (let k = 0; k < 8; k++) {
        const nx = x + DX[k], ny = y + DY[k];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (prev[ni] !== -1 || !passable(nx, ny)) continue;
        if (k >= 4 && (!passable(x + DX[k], y) || !passable(x, y + DY[k]))) continue;
        prev[ni] = i;
        queue[tail++] = ni;
      }
    }
    if (prev[goal] === -1) return null;

    const path = [];
    for (let i = goal; i !== start; i = prev[i]) {
      path.push({ x: (i % w) * TS + TS / 2, y: ((i / w) | 0) * TS + TS / 2 });
    }
    path.reverse();
    // Final waypoint is the exact goal
    path[path.length - 1] = { x: gx, y: gy };
    return path;
  }

  /** Check if two world positions have line of sight */
  hasLOS(x1, y1, x2, y2) {
    const dx   = x2 - x1;
    const dy   = y2 - y1;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 1) return true;

    const nx   = dx / dist;
    const ny   = dy / dist;
    const step = TS * 0.5;
    const steps = Math.floor(dist / step);

    for (let i = 1; i < steps; i++) {
      const wx = x1 + nx * i * step;
      const wy = y1 + ny * i * step;
      const tx = Math.floor(wx / TS);
      const ty = Math.floor(wy / TS);
      if (this.dungeon.getTile(tx, ty) === TILE.WALL) return false;
    }
    return true;
  }
}
