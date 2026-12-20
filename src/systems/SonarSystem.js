// ============================================================
// ECHO DUNGEON — SonarSystem
// Manages sonar pulses: expand, reveal, fade, produce noise
// ============================================================
import { CONFIG } from '../config.js';

export class SonarSystem {
  constructor(noiseSystem, fogOfWar, audio) {
    this.noiseSystem = noiseSystem;
    this.fogOfWar    = fogOfWar;
    this.audio       = audio;

    this._pulses    = [];
    this._cooldowns = { whisper: 0, normal: 0, scream: 0 };

    // Revealed entities this frame
    this._revealedEntities = new Set();
  }

  update(dt, timeMs) {
    // Update cooldowns
    for (const k of Object.keys(this._cooldowns)) {
      this._cooldowns[k] = Math.max(0, this._cooldowns[k] - dt);
    }

    // Update pulses
    for (let i = this._pulses.length - 1; i >= 0; i--) {
      const p = this._pulses[i];
      p.elapsed += dt;

      const progress = p.elapsed / p.lifespanMs;
      p.radius = p.maxRadius * Math.min(1, progress * 1.3);
      p.alpha  = Math.max(0, 1 - progress);

      if (p.elapsed >= p.lifespanMs) {
        this._pulses.splice(i, 1);
      }
    }
  }

  /**
   * Emit a sonar pulse.
   * @param {number} x - World x
   * @param {number} y - World y
   * @param {'whisper'|'normal'|'scream'} strength
   * @param {number} timeMs - Current time
   */
  emitPulse(x, y, strength, timeMs) {
    const cd = this._cooldowns[strength];
    if (cd > 0) return false;

    const cfg = CONFIG.PULSE[strength.toUpperCase()];
    if (!cfg) return false;

    this._cooldowns[strength] = CONFIG.PULSE_COOLDOWNS[strength];

    const pulse = {
      x, y,
      strength,
      maxRadius:  cfg.radius,
      radius:     0,
      alpha:      1,
      elapsed:    0,
      lifespanMs: cfg.life * 1000,
      color:      cfg.color,
      noise:      cfg.noise,
    };

    this._pulses.push(pulse);

    // Emit noise event
    this.noiseSystem.emitNoise(x, y, cfg.noise, `pulse_${strength}`);

    // Play audio
    if (this.audio) this.audio.playPulse(strength);

    // Reveal fog
    if (this.fogOfWar) {
      const expiresAt = timeMs + CONFIG.REVEAL_DURATION;
      this.fogOfWar.applySonar(x, y, cfg.radius, timeMs, expiresAt);
    }

    return true;
  }

  /** Check which entities are within any active pulse */
  revealEntities(entities, timeMs) {
    this._revealedEntities.clear();

    for (const pulse of this._pulses) {
      for (const entity of entities) {
        const dx = entity.x - pulse.x;
        const dy = entity.y - pulse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= pulse.radius + 8) {
          this._revealedEntities.add(entity);
          entity.revealedUntil = timeMs + CONFIG.ENEMY_REVEAL;
        }
      }
    }

    return this._revealedEntities;
  }

  getRevealedEntities() { return this._revealedEntities; }

  getCooldown(strength) { return this._cooldowns[strength] || 0; }

  isReady(strength) { return this._cooldowns[strength] <= 0; }

  render(ctx) {
    for (const p of this._pulses) {
      if (p.alpha <= 0.01) continue;

      // Ring
      const outerA = p.alpha * 0.7;
      const innerA = p.alpha * 0.15;

      // Outer ring
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `${p.color}${outerA.toFixed(2)})`;
      ctx.lineWidth   = 1.5;
      ctx.stroke();

      // Soft fill
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius);
      grad.addColorStop(0,   `${p.color}${(innerA * 0.5).toFixed(2)})`);
      grad.addColorStop(0.7, `${p.color}${(innerA * 0.3).toFixed(2)})`);
      grad.addColorStop(1,   `${p.color}0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();

      // Second trailing ring (echo)
      if (p.radius > 20) {
        const tr = p.radius * 0.65;
        ctx.beginPath();
        ctx.arc(p.x, p.y, tr, 0, Math.PI * 2);
        ctx.strokeStyle = `${p.color}${(outerA * 0.35).toFixed(2)})`;
        ctx.lineWidth   = 1;
        ctx.stroke();
      }
    }
  }

  /** Fake echo from The Resonance / misleading echo */
  emitFakeEcho(x, y, timeMs) {
    const pulse = {
      x, y,
      strength:   'normal',
      maxRadius:  120,
      radius:     0,
      alpha:      0.6,
      elapsed:    0,
      lifespanMs: 1200,
      color:      'rgba(227,75,85,',
      noise:      0,
    };
    this._pulses.push(pulse);
    if (this.audio) this.audio.playFakeEcho();
  }
}
