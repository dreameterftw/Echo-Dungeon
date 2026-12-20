// ============================================================
// ECHO DUNGEON — Camera
// Smooth follow camera with shake support
// ============================================================
import { CONFIG } from '../config.js';

export class Camera {
  constructor() {
    this.x      = 0;
    this.y      = 0;
    this._targetX = 0;
    this._targetY = 0;
    this.lerp   = 0.10;    // smoothing (0=instant, 1=no movement)

    // Screen shake
    this._shakeTime  = 0;
    this._shakeMag   = 0;
    this._shakeX     = 0;
    this._shakeY     = 0;
    this.shakeEnabled = true;
  }

  follow(entity) {
    const hw = CONFIG.INTERNAL_WIDTH  / 2;
    const hh = CONFIG.INTERNAL_HEIGHT / 2;
    this._targetX = entity.x - hw;
    this._targetY = entity.y - hh;
  }

  /** Jump straight to an entity (no smoothing) */
  snap(entity) {
    this.follow(entity);
    this.x = this._targetX;
    this.y = this._targetY;
  }

  update(dt) {
    // Frame-rate independent smooth follow
    const k = 1 - Math.pow(1 - this.lerp, dt / 16.67);
    this.x += (this._targetX - this.x) * k;
    this.y += (this._targetY - this.y) * k;

    // Shake
    if (this._shakeTime > 0) {
      this._shakeTime -= dt;
      const mag = this._shakeMag * (this._shakeTime / this._shakeFullTime);
      this._shakeX = (Math.random() - 0.5) * mag * 2;
      this._shakeY = (Math.random() - 0.5) * mag * 2;
    } else {
      this._shakeX = 0;
      this._shakeY = 0;
    }
  }

  shake(magnitude = 4, durationMs = 300) {
    if (!this.shakeEnabled) return;
    this._shakeMag      = magnitude;
    this._shakeTime     = durationMs;
    this._shakeFullTime = durationMs;
  }

  /** Apply camera transform to canvas context */
  begin(ctx) {
    ctx.save();
    const ox = Math.round(this.x + this._shakeX);
    const oy = Math.round(this.y + this._shakeY);
    ctx.translate(-ox, -oy);
  }

  end(ctx) {
    ctx.restore();
  }

  /** Convert screen coords to world coords */
  screenToWorld(sx, sy) {
    return {
      x: sx + this.x + this._shakeX,
      y: sy + this.y + this._shakeY,
    };
  }

  /** Convert world coords to screen coords */
  worldToScreen(wx, wy) {
    return {
      x: wx - this.x - this._shakeX,
      y: wy - this.y - this._shakeY,
    };
  }
}
