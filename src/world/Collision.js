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

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        const tile = this.dungeon.getTile(tx, ty);
        if (tile === TILE.EXIT || tile === TILE.DOOR || tile === TILE.KEY ||
            tile === TILE.CRYSTAL || tile === TILE.CHEST || tile === TILE.SWITCH) {
          const tileCx = (tx + 0.5) * TS;
          const tileCy = (ty + 0.5) * TS;
          const dist = Math.hypot(wx - tileCx, wy - tileCy);
          if (dist <= range) {
            return { tx, ty, tile };
          }
        }
      }
    }
    return null;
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
