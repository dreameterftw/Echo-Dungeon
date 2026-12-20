// ============================================================
// ECHO DUNGEON — FogOfWar
// Per-tile light state: lantern (this frame) + sonar (timed)
// Visible  = lantern or active sonar reveal
// Remembered = seen before; rendered from the TileMap memory,
//              which does NOT update when the dungeon changes.
// Unknown  = never seen
// ============================================================
import { CONFIG } from '../config.js';

const TS = CONFIG.TILE_SIZE;

export class FogOfWar {
  constructor(tileMap) {
    this.tileMap = tileMap;
    const n = tileMap.w * tileMap.h;
    this.sonarUntil = new Float64Array(n);   // game-ms expiry of sonar reveal
    this.sonarStart = new Float64Array(n);   // game-ms when revealed (for edge flash)
    this.lantern    = new Float32Array(n);   // lantern intensity this frame (0..1)
    this._lanternList = [];
    this.now = 0;

    /** Optional fn(tx, ty, originX, originY) => true if sonar can't reach this tile */
    this.sonarBlocker = null;
  }

  beginFrame(now) {
    this.now = now;
    for (const i of this._lanternList) this.lantern[i] = 0;
    this._lanternList.length = 0;
  }

  /** Mark tiles around the lantern as visible this frame */
  applyLantern(wx, wy, radius) {
    this._forDisc(wx, wy, radius, (i, tx, ty, d) => {
      const v = Math.max(0.25, 1 - d / radius);
      if (v > this.lantern[i]) {
        if (this.lantern[i] === 0) this._lanternList.push(i);
        this.lantern[i] = v;
      }
      this.tileMap.remember(tx, ty);
    });
  }

  /** Reveal tiles within radius of a sonar pulse until expiresAt */
  applySonar(wx, wy, radius, expiresAt) {
    const blocker = this.sonarBlocker;
    this._forDisc(wx, wy, radius, (i, tx, ty) => {
      if (blocker && blocker(tx, ty, wx, wy)) return;
      if (this.sonarUntil[i] < this.now) this.sonarStart[i] = this.now;
      if (expiresAt > this.sonarUntil[i]) this.sonarUntil[i] = expiresAt;
      this.tileMap.remember(tx, ty);
    });
  }

  /** 0..1 sonar strength for tile index (fades out over the last second) */
  sonarLevel(i) {
    const rem = this.sonarUntil[i] - this.now;
    if (rem <= 0) return 0;
    return Math.min(1, rem / 1200);
  }

  /** Combined light level used by renderers */
  lightLevel(i) {
    const l = this.lantern[i];
    const s = this.sonarLevel(i) * 0.6;
    return l > s ? l : s;
  }

  isVisibleWorld(wx, wy) {
    const tx = Math.floor(wx / TS), ty = Math.floor(wy / TS);
    if (tx < 0 || ty < 0 || tx >= this.tileMap.w || ty >= this.tileMap.h) return false;
    return this.lightLevel(ty * this.tileMap.w + tx) > 0.05;
  }

  /** Is world position currently lit by the lantern */
  isLanternLit(wx, wy) {
    const tx = Math.floor(wx / TS), ty = Math.floor(wy / TS);
    if (tx < 0 || ty < 0 || tx >= this.tileMap.w || ty >= this.tileMap.h) return false;
    return this.lantern[ty * this.tileMap.w + tx] > 0;
  }

  _forDisc(wx, wy, radius, fn) {
    const w = this.tileMap.w, h = this.tileMap.h;
    const x0 = Math.max(0, Math.floor((wx - radius) / TS));
    const y0 = Math.max(0, Math.floor((wy - radius) / TS));
    const x1 = Math.min(w - 1, Math.floor((wx + radius) / TS));
    const y1 = Math.min(h - 1, Math.floor((wy + radius) / TS));
    const r2 = radius * radius;
    for (let ty = y0; ty <= y1; ty++) {
      const cy = ty * TS + TS / 2 - wy;
      for (let tx = x0; tx <= x1; tx++) {
        const cx = tx * TS + TS / 2 - wx;
        const d2 = cx * cx + cy * cy;
        if (d2 <= r2) fn(ty * w + tx, tx, ty, Math.sqrt(d2));
      }
    }
  }

  /** Screen-space vignette */
  render(ctx, w, h) {
    if (!this._vignette || this._vw !== w || this._vh !== h) {
      this._vw = w; this._vh = h;
      this._vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.85);
      this._vignette.addColorStop(0, 'rgba(0,0,0,0)');
      this._vignette.addColorStop(1, 'rgba(0,0,0,0.6)');
    }
    ctx.fillStyle = this._vignette;
    ctx.fillRect(0, 0, w, h);
  }
}
