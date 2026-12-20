// ============================================================
// ECHO DUNGEON — LightingSystem
// Lantern: small radius, flickers, less reliable near danger.
// Darkness itself comes from tile visibility (FogOfWar); this
// layer adds the warm glow and a soft falloff that never hides
// what sonar has revealed.
// ============================================================
import { CONFIG } from '../config.js';

export class LightingSystem {
  constructor(fogOfWar) {
    this.fogOfWar     = fogOfWar;
    this._baseRadius  = CONFIG.LANTERN_RADIUS;
    this.radiusMult   = 1;
    /** 0 = steady, 1 = very unreliable (danger nearby / dead zone) */
    this.unreliability = 0;
    this.reducedEffects = false;
    this._dip = 0;          // current flicker dip
    this._dipTimer = 0;
    this.currentRadius = this._baseRadius;
  }

  update(dt, player, timeMs) {
    // Random dips become more frequent with unreliability
    this._dipTimer -= dt;
    if (this._dipTimer <= 0) {
      const chance = 0.15 + this.unreliability * 0.7;
      this._dip = (!this.reducedEffects && Math.random() < chance) ? 0.25 + Math.random() * 0.35 * (0.5 + this.unreliability) : 0;
      this._dipTimer = this._dip ? 60 + Math.random() * 120 : 400 + Math.random() * 1500 * (1 - this.unreliability * 0.8);
    }
    const flicker = this._getFlicker(timeMs);
    this.currentRadius = this._baseRadius * this.radiusMult * flicker;
    this.fogOfWar.applyLantern(player.x, player.y, this.currentRadius);
  }

  _getFlicker(timeMs) {
    if (this.reducedEffects) return 1;
    const t = timeMs / 1000;
    const wobble = 1 + 0.035 * Math.sin(t * 7.3) + 0.025 * Math.sin(t * 13.1) + 0.015 * Math.sin(t * 23.7);
    return Math.max(0.45, wobble - this._dip);
  }

  /** Dust motes drifting through the lantern light (world space) */
  renderMotes(ctx, player, timeMs) {
    if (this.reducedEffects) return;
    if (!this._motes) {
      this._motes = [];
      for (let i = 0; i < 18; i++) {
        this._motes.push({ ox: (Math.random() - 0.5) * 90, oy: (Math.random() - 0.5) * 90,
          sp: 0.004 + Math.random() * 0.01, ph: Math.random() * 1000 });
      }
    }
    const R = this.currentRadius;
    const t = timeMs;
    for (const m of this._motes) {
      // Slow wandering orbit around a fixed point relative to the world grid
      const wx = Math.floor(player.x / 96) * 96 + m.ox * 1.1 + Math.sin(t * m.sp * 0.1 + m.ph) * 14;
      const wy = Math.floor(player.y / 96) * 96 + m.oy * 1.1 + ((t * m.sp * 2 + m.ph) % 120) - 60;
      // Wrap motes into a box around the player
      const x = player.x + ((((wx - player.x) % 96) + 144) % 96) - 48;
      const y = player.y + ((((wy - player.y) % 96) + 144) % 96) - 48;
      const d = Math.hypot(x - player.x, y - player.y);
      if (d > R) continue;
      const a = (1 - d / R) * (0.35 + 0.25 * Math.sin(t / 300 + m.ph));
      if (a <= 0.02) continue;
      ctx.fillStyle = `rgba(255,220,160,${a.toFixed(2)})`;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }

  /** Screen-space glow + soft falloff. Call after the world is drawn. */
  renderDarkness(ctx, player, camera, canvasW, canvasH) {
    const radius = this.currentRadius;
    const sx = player.x - camera.x;
    const sy = player.y - camera.y;

    // Soft falloff (max 45% black) — keeps sonar-revealed areas readable
    const grad = ctx.createRadialGradient(sx, sy, radius * 0.6, sx, sy, radius * 4);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(2,3,6,0.45)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Warm lantern glow (additive)
    const prev = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(sx, sy - 2, 0, sx, sy - 2, radius * 1.1);
    const b = 0.10 * (radius / this._baseRadius);
    glow.addColorStop(0,   `rgba(255,190,90,${b.toFixed(3)})`);
    glow.addColorStop(0.5, `rgba(255,150,50,${(b * 0.45).toFixed(3)})`);
    glow.addColorStop(1,   'rgba(255,140,40,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - radius * 1.2, sy - radius * 1.2, radius * 2.4, radius * 2.4);
    ctx.globalCompositeOperation = prev;
  }
}
