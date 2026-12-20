// ============================================================
// ECHO DUNGEON — FogOfWar
// Tracks revealed tiles + renders darkness overlay
// ============================================================
import { CONFIG } from '../config.js';
import { VIS }    from './TileMap.js';

const TS = CONFIG.TILE_SIZE;

export class FogOfWar {
  constructor(tileMap, camera) {
    this.tileMap  = tileMap;
    this.camera   = camera;

    // Currently lit tiles this frame (tile key -> expiry time)
    this._litTiles    = new Map();   // "tx,ty" -> expiresAt ms (0 = permanent)
    this._litTilesSet = new Set();   // used for rendering
  }

  /** Mark a region around a world position as fully visible (from lantern) */
  applyLantern(wx, wy, radius, timeMs) {
    const cx = wx / TS;
    const cy = wy / TS;
    const r  = radius / TS;

    const x0 = Math.max(0, Math.floor(cx - r) - 1);
    const y0 = Math.max(0, Math.floor(cy - r) - 1);
    const x1 = Math.min(this.tileMap.w - 1, Math.ceil(cx + r) + 1);
    const y1 = Math.min(this.tileMap.h - 1, Math.ceil(cy + r) + 1);

    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const dx = cx - (tx + 0.5);
        const dy = cy - (ty + 0.5);
        if (dx * dx + dy * dy <= r * r) {
          const key = `${tx},${ty}`;
          this._litTiles.set(key, 0);  // permanent (lantern)
          this._litTilesSet.add(key);
          if (this.tileMap.getVis(tx, ty) < VIS.REMEMBERED) {
            this.tileMap.setVis(tx, ty, VIS.REMEMBERED);
          }
        }
      }
    }
  }

  /** Apply a sonar pulse reveal at a world position */
  applySonar(wx, wy, radius, timeMs, expiresAt) {
    const cx = wx / TS;
    const cy = wy / TS;
    const r  = radius / TS;

    const x0 = Math.max(0, Math.floor(cx - r) - 1);
    const y0 = Math.max(0, Math.floor(cy - r) - 1);
    const x1 = Math.min(this.tileMap.w - 1, Math.ceil(cx + r) + 1);
    const y1 = Math.min(this.tileMap.h - 1, Math.ceil(cy + r) + 1);

    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const dx = cx - (tx + 0.5);
        const dy = cy - (ty + 0.5);
        if (dx * dx + dy * dy <= r * r) {
          const key = `${tx},${ty}`;
          // Keep the latest expiry
          const existing = this._litTiles.get(key) || 0;
          if (existing === 0 || expiresAt > existing) {
            this._litTiles.set(key, expiresAt);
          }
          this._litTilesSet.add(key);
          this.tileMap.setVis(tx, ty, VIS.VISIBLE);
        }
      }
    }
  }

  update(timeMs) {
    // Expire temporary reveals
    for (const [key, exp] of this._litTiles) {
      if (exp !== 0 && timeMs > exp) {
        this._litTiles.delete(key);
        this._litTilesSet.delete(key);

        // Downgrade from VISIBLE to REMEMBERED
        const [tx, ty] = key.split(',').map(Number);
        if (this.tileMap.getVis(tx, ty) === VIS.VISIBLE) {
          this.tileMap.setVis(tx, ty, VIS.REMEMBERED);
        }
      }
    }
  }

  getLitTilesSet() {
    return this._litTilesSet;
  }

  /** Render the darkness overlay */
  render(ctx, canvasW, canvasH) {
    // The darkness is handled per-tile in TileMap.render
    // Here we render the vignette around the edges
    this._renderVignette(ctx, canvasW, canvasH);
  }

  _renderVignette(ctx, w, h) {
    const gradient = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.8);
    gradient.addColorStop(0,   'rgba(0,0,0,0)');
    gradient.addColorStop(1,   'rgba(0,0,0,0.65)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  }
}
