// ============================================================
// ECHO DUNGEON — LightingSystem
// Renders the lantern glow and darkness overlay
// ============================================================
import { CONFIG } from '../config.js';

export class LightingSystem {
  constructor(fogOfWar) {
    this.fogOfWar = fogOfWar;
    this._flickerPhase = 0;
    this._flickerVal   = 1.0;
    this._baseRadius   = CONFIG.LANTERN_RADIUS;
  }

  update(dt, player, timeMs) {
    // Update fog with lantern position
    const flicker = this._getFlicker(timeMs);
    const radius  = this._baseRadius * flicker;
    this.fogOfWar.applyLantern(player.x, player.y, radius, timeMs);
  }

  _getFlicker(timeMs) {
    const t = timeMs / 1000;
    // Layered noise
    const v = 1.0
      + 0.04 * Math.sin(t * 7.3)
      + 0.03 * Math.sin(t * 13.1)
      + 0.02 * Math.sin(t * 23.7);

    // Occasional larger flicker
    if (Math.sin(t * 3.1) > 0.97) {
      return 0.65 + Math.random() * 0.2;
    }
    return Math.max(0.6, Math.min(1.1, v));
  }

  /**
   * Render the darkness overlay and lantern glow on top of the world.
   * Call this AFTER the world is drawn.
   */
  renderDarkness(ctx, player, camera, canvasW, canvasH, timeMs) {
    const flicker = this._getFlicker(timeMs);
    const radius  = (this._baseRadius + 8) * flicker;

    // Convert player world pos to screen pos
    const sx = player.x - camera.x;
    const sy = player.y - camera.y;

    // Dark overlay with lantern cutout
    const grad = ctx.createRadialGradient(sx, sy, radius * 0.3, sx, sy, radius * 2.8);
    grad.addColorStop(0,   'rgba(0,0,0,0)');
    grad.addColorStop(0.3, 'rgba(0,0,0,0)');
    grad.addColorStop(0.65,'rgba(0,0,0,0.75)');
    grad.addColorStop(1,   'rgba(0,0,0,0.97)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Warm lantern glow
    const lanternGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius * 0.9);
    const brightness = 0.07 * flicker;
    lanternGrad.addColorStop(0,   `rgba(255,210,100,${brightness})`);
    lanternGrad.addColorStop(0.5, `rgba(255,180,60,${brightness * 0.5})`);
    lanternGrad.addColorStop(1,   'rgba(255,160,40,0)');
    ctx.fillStyle = lanternGrad;
    ctx.beginPath();
    ctx.arc(sx, sy, radius * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
}
