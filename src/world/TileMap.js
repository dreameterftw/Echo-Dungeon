// ============================================================
// ECHO DUNGEON — TileMap
// Handles rendering tiles with fog-of-war visibility
// ============================================================
import { CONFIG } from '../config.js';
import { TILE } from './DungeonGenerator.js';

const TS = CONFIG.TILE_SIZE;
const C  = CONFIG.COLOR;

// Visibility constants
export const VIS = {
  UNKNOWN:    0,
  REMEMBERED: 1,
  VISIBLE:    2,
};

export class TileMap {
  constructor(dungeon) {
    this.dungeon = dungeon;
    this.w       = dungeon.mapW;
    this.h       = dungeon.mapH;

    // Visibility grid
    this.vis = [];
    for (let y = 0; y < this.h; y++) {
      this.vis[y] = new Uint8Array(this.w).fill(VIS.UNKNOWN);
    }

    // Animated tiles
    this._animTime = 0;
  }

  update(dt) {
    this._animTime += dt;
  }

  /** Reveal tiles within radius around world position */
  revealAt(wx, wy, radius, permanent = false) {
    const tx0 = Math.floor((wx - radius) / TS);
    const ty0 = Math.floor((wy - radius) / TS);
    const tx1 = Math.ceil((wx  + radius) / TS);
    const ty1 = Math.ceil((wy  + radius) / TS);
    const cx  = wx / TS;
    const cy  = wy / TS;

    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
        const dx = cx - (tx + 0.5);
        const dy = cy - (ty + 0.5);
        if (dx * dx + dy * dy <= (radius / TS) * (radius / TS)) {
          if (permanent) {
            this.vis[ty][tx] = VIS.VISIBLE;
          } else if (this.vis[ty][tx] < VIS.VISIBLE) {
            this.vis[ty][tx] = VIS.REMEMBERED;
          }
        }
      }
    }
  }

  setVisible(wx, wy, radius) {
    this.revealAt(wx, wy, radius, false);
  }

  /** Mark a region as remembered (called after lantern reveal) */
  rememberRegion(tx0, ty0, tx1, ty1) {
    for (let ty = Math.max(0, ty0); ty <= Math.min(this.h - 1, ty1); ty++) {
      for (let tx = Math.max(0, tx0); tx <= Math.min(this.w - 1, tx1); tx++) {
        if (this.vis[ty][tx] === VIS.VISIBLE) {
          this.vis[ty][tx] = VIS.REMEMBERED;
        }
      }
    }
  }

  getVis(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return VIS.UNKNOWN;
    return this.vis[ty][tx];
  }

  setVis(tx, ty, v) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return;
    this.vis[ty][tx] = v;
  }

  render(ctx, camera, currentlyLitTiles) {
    const camX = Math.floor(camera.x);
    const camY = Math.floor(camera.y);

    const startTX = Math.max(0, Math.floor(camX / TS) - 1);
    const startTY = Math.max(0, Math.floor(camY / TS) - 1);
    const endTX   = Math.min(this.w - 1, startTX + Math.ceil(CONFIG.INTERNAL_WIDTH  / TS) + 2);
    const endTY   = Math.min(this.h - 1, startTY + Math.ceil(CONFIG.INTERNAL_HEIGHT / TS) + 2);

    for (let ty = startTY; ty <= endTY; ty++) {
      for (let tx = startTX; tx <= endTX; tx++) {
        const tile = this.dungeon.getTile(tx, ty);
        const vis  = this.getVis(tx, ty);

        if (vis === VIS.UNKNOWN) continue;

        const isLit = currentlyLitTiles && currentlyLitTiles.has(`${tx},${ty}`);
        const px    = tx * TS;
        const py    = ty * TS;

        this._renderTile(ctx, tile, px, py, vis, isLit);
      }
    }
  }

  _renderTile(ctx, tile, px, py, vis, isLit) {
    const alpha = vis === VIS.VISIBLE ? 1.0 : (vis === VIS.REMEMBERED ? 0.45 : 0);
    if (alpha === 0) return;

    ctx.globalAlpha = alpha;

    switch (tile) {
      case TILE.WALL: {
        ctx.fillStyle = isLit ? C.WALL_LIT : C.WALL;
        ctx.fillRect(px, py, TS, TS);
        // Add subtle top highlight
        ctx.fillStyle = isLit ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)';
        ctx.fillRect(px, py, TS, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(px, py + TS - 2, TS, 2);
        break;
      }
      case TILE.FLOOR:
      case TILE.ENTRY: {
        ctx.fillStyle = isLit ? C.FLOOR_LIT : C.FLOOR_MEM;
        ctx.fillRect(px, py, TS, TS);
        // Subtle stone texture
        if (vis === VIS.VISIBLE) {
          this._drawFloorDetail(ctx, px, py);
        }
        if (tile === TILE.ENTRY) {
          ctx.fillStyle = 'rgba(54,217,245,0.15)';
          ctx.fillRect(px + 2, py + 2, TS - 4, TS - 4);
        }
        break;
      }
      case TILE.EXIT: {
        ctx.fillStyle = isLit ? C.FLOOR_LIT : C.FLOOR_MEM;
        ctx.fillRect(px, py, TS, TS);
        this._renderExit(ctx, px, py);
        break;
      }
      case TILE.DOOR: {
        ctx.fillStyle = '#3A2510';
        ctx.fillRect(px, py, TS, TS);
        ctx.fillStyle = '#6B4520';
        ctx.fillRect(px + 2, py + 1, TS - 4, TS - 2);
        // Door frame
        ctx.fillStyle = '#8B6530';
        ctx.fillRect(px + 1, py, 2, TS);
        ctx.fillRect(px + TS - 3, py, 2, TS);
        // Handle
        ctx.fillStyle = C.GOLD;
        ctx.fillRect(px + TS - 5, py + 6, 2, 3);
        break;
      }
      case TILE.KEY: {
        ctx.fillStyle = isLit ? C.FLOOR_LIT : C.FLOOR_MEM;
        ctx.fillRect(px, py, TS, TS);
        this._renderKey(ctx, px + TS / 2, py + TS / 2);
        break;
      }
      case TILE.CRYSTAL: {
        ctx.fillStyle = isLit ? C.FLOOR_LIT : C.FLOOR_MEM;
        ctx.fillRect(px, py, TS, TS);
        this._renderCrystal(ctx, px + TS / 2, py + TS / 2, isLit);
        break;
      }
      case TILE.CHEST: {
        ctx.fillStyle = isLit ? C.FLOOR_LIT : C.FLOOR_MEM;
        ctx.fillRect(px, py, TS, TS);
        this._renderChest(ctx, px, py);
        break;
      }
      default: {
        ctx.fillStyle = C.FLOOR;
        ctx.fillRect(px, py, TS, TS);
      }
    }

    ctx.globalAlpha = 1.0;
  }

  _drawFloorDetail(ctx, px, py) {
    // Subtle cracks / stone lines
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth   = 1;
    ctx.beginPath();
    ctx.moveTo(px + 3, py + 7);
    ctx.lineTo(px + 7, py + 5);
    ctx.moveTo(px + 10, py + 11);
    ctx.lineTo(px + 13, py + 9);
    ctx.stroke();
  }

  _renderExit(ctx, px, py) {
    const t = this._animTime / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);

    ctx.fillStyle = `rgba(54,217,245,${0.1 + pulse * 0.15})`;
    ctx.fillRect(px + 2, py + 2, TS - 4, TS - 4);

    // Arrow pointing down
    ctx.fillStyle = `rgba(54,217,245,${0.5 + pulse * 0.4})`;
    ctx.beginPath();
    ctx.moveTo(px + TS / 2, py + 11);
    ctx.lineTo(px + TS / 2 - 4, py + 6);
    ctx.lineTo(px + TS / 2 + 4, py + 6);
    ctx.closePath();
    ctx.fill();

    // Outer glow ring
    ctx.strokeStyle = `rgba(54,217,245,${0.3 + pulse * 0.3})`;
    ctx.lineWidth   = 1;
    ctx.strokeRect(px + 1, py + 1, TS - 2, TS - 2);
  }

  _renderKey(ctx, cx, cy) {
    ctx.fillStyle = C.GOLD;
    // Key head (circle)
    ctx.beginPath();
    ctx.arc(cx - 2, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    // Key blade
    ctx.fillRect(cx, cy - 1, 5, 2);
    ctx.fillRect(cx + 3, cy + 1, 1, 2);
    ctx.fillRect(cx + 5, cy + 1, 1, 2);
  }

  _renderCrystal(ctx, cx, cy, isLit) {
    const t     = this._animTime / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.5);
    const color = isLit ? `rgba(138,104,199,${0.5 + pulse * 0.4})`
                        : `rgba(138,104,199,${0.3 + pulse * 0.2})`;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx,     cy - 6);
    ctx.lineTo(cx + 3, cy - 1);
    ctx.lineTo(cx + 4, cy + 4);
    ctx.lineTo(cx,     cy + 6);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.lineTo(cx - 3, cy - 1);
    ctx.closePath();
    ctx.fill();

    // Inner shine
    ctx.fillStyle = `rgba(255,255,255,${0.2 + pulse * 0.15})`;
    ctx.beginPath();
    ctx.moveTo(cx - 1, cy - 4);
    ctx.lineTo(cx + 1, cy - 2);
    ctx.lineTo(cx,     cy + 1);
    ctx.closePath();
    ctx.fill();
  }

  _renderChest(ctx, px, py) {
    ctx.fillStyle = '#5C3D1E';
    ctx.fillRect(px + 1, py + 4, TS - 2, TS - 6);
    ctx.fillStyle = '#8B6530';
    ctx.fillRect(px + 1, py + 4, TS - 2, 4);
    ctx.fillStyle = C.GOLD;
    ctx.fillRect(px + 6, py + 7, 3, 2);
  }
}
