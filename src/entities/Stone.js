// ============================================================
// ECHO DUNGEON — Stone (thrown distraction)
// ============================================================
import { CONFIG } from '../config.js';

export class Stone {
  constructor(ox, oy, targetX, targetY, noiseSystem, audio) {
    this.x      = ox;
    this.y      = oy;
    this.alive  = true;

    const dx   = targetX - ox;
    const dy   = targetY - oy;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const capped = Math.min(dist, CONFIG.STONE_RANGE);

    this.vx = (dx / dist) * CONFIG.STONE_SPEED;
    this.vy = (dy / dist) * CONFIG.STONE_SPEED;

    this._travelRemaining = capped;
    this._noiseSystem     = noiseSystem;
    this._audio           = audio;

    this._trailTimer = 0;
  }

  update(dt, collision) {
    if (!this.alive) return;

    const traveled = CONFIG.STONE_SPEED * dt * 0.001;
    this._travelRemaining -= traveled;

    this.x += this.vx * dt * 0.001;
    this.y += this.vy * dt * 0.001;

    // Check wall collision
    if (collision.isSolid(this.x, this.y)) {
      this._land();
    }

    // Reached target
    if (this._travelRemaining <= 0) {
      this._land();
    }

    this._trailTimer += dt;
  }

  _land() {
    if (!this.alive) return;
    this.alive = false;

    // Emit large noise event (distraction)
    this._noiseSystem.emitNoise(this.x, this.y, CONFIG.STONE_NOISE, 'stone');

    if (this._audio) this._audio.playStoneImpact();
  }

  render(ctx) {
    if (!this.alive) return;

    // Trail
    ctx.fillStyle = 'rgba(139,115,85,0.4)';
    ctx.beginPath();
    ctx.arc(this.x - this.vx * 0.015, this.y - this.vy * 0.015, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Stone
    ctx.fillStyle = '#8B7355';
    ctx.beginPath();
    ctx.arc(this.x, this.y, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}
