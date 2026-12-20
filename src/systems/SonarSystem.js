// ============================================================
// ECHO DUNGEON — SonarSystem
// Pulses expand from a point, reveal tiles as the ring passes,
// reveal entities, fade, and emit a noise event.
// ============================================================
import { CONFIG } from '../config.js';

// Colour palettes (accessibility option). Values are "r,g,b".
export const PULSE_PALETTES = {
  default:      { whisper: '54,217,245',  normal: '138,104,199', scream: '227,75,85',  echo: '138,104,199', fake: '227,75,85' },
  highContrast: { whisper: '255,255,255', normal: '255,214,10',  scream: '255,120,0',  echo: '120,200,255', fake: '255,0,200' },
};

export class SonarSystem {
  constructor(noiseSystem, fogOfWar, audio) {
    this.noiseSystem = noiseSystem;
    this.fogOfWar    = fogOfWar;
    this.audio       = audio;

    this._pulses    = [];
    this._cooldowns = { whisper: 0, normal: 0, scream: 0 };
    this._revealedEntities = new Set();
    this.palette = PULSE_PALETTES.default;
    this.reducedEffects = false;

    /** fn(x, y) => { radius: mult, noise: mult } — set by game (dead zones) */
    this.zoneModifier = null;
    /** Called with (pulse) whenever a player pulse is emitted */
    this.onPulse = null;
    this._nextId = 1;
  }

  setPalette(mode) {
    this.palette = PULSE_PALETTES[mode] || PULSE_PALETTES.default;
  }

  get pulses() { return this._pulses; }

  update(dt, timeMs) {
    for (const k in this._cooldowns) {
      this._cooldowns[k] = Math.max(0, this._cooldowns[k] - dt);
    }
    for (let i = this._pulses.length - 1; i >= 0; i--) {
      const p = this._pulses[i];
      p.elapsed += dt;
      const progress = p.elapsed / p.lifespanMs;
      // Ease-out expansion: fast at first, then slows
      const e = 1 - Math.pow(1 - Math.min(1, progress * 1.25), 2);
      p.radius = p.maxRadius * e;
      p.alpha  = Math.max(0, 1 - progress) * p.baseAlpha;

      // Reveal tiles as the ring passes (fake echoes reveal nothing)
      if (p.reveals && this.fogOfWar && p.radius > p.revealedRadius + 2) {
        this.fogOfWar.applySonar(p.x, p.y, p.radius, timeMs + p.revealMs);
        p.revealedRadius = p.radius;
      }
      if (p.elapsed >= p.lifespanMs) this._pulses.splice(i, 1);
    }
  }

  /**
   * Emit a player sonar pulse.
   * @param {'whisper'|'normal'|'scream'} strength
   * @param {object} opts { radiusMult, noiseMult, silent, ignoreCooldown }
   * @returns {object|false} the pulse, or false if on cooldown
   */
  emitPulse(x, y, strength, timeMs, opts = {}) {
    if (!opts.ignoreCooldown && this._cooldowns[strength] > 0) return false;
    const cfg = CONFIG.PULSE[strength.toUpperCase()];
    if (!cfg) return false;
    this._cooldowns[strength] = CONFIG.PULSE_COOLDOWNS[strength];

    let radiusMult = opts.radiusMult ?? 1;
    let noiseMult  = opts.noiseMult  ?? 1;
    let inDeadZone = false;
    if (this.zoneModifier) {
      const z = this.zoneModifier(x, y);
      if (z) { radiusMult *= z.radius; noiseMult *= z.noise; inDeadZone = z.radius < 1; }
    }

    const pulse = this._makePulse(x, y, {
      strength,
      maxRadius:  cfg.radius * radiusMult,
      lifespanMs: cfg.life * 1000,
      rgb:        this.palette[strength],
      reveals:    true,
      revealMs:   CONFIG.REVEAL_DURATION,
      kind:       'player',
    });
    pulse.noise = cfg.noise * noiseMult;
    pulse.inDeadZone = inDeadZone;
    pulse.silent = !!opts.silent;
    this._pulses.push(pulse);

    if (pulse.noise > 0) this.noiseSystem.emitNoise(x, y, pulse.noise, `pulse_${strength}`);
    if (this.audio) {
      if (opts.silent) this.audio.playPulse('whisper', 0.4);
      else this.audio.playPulse(strength, inDeadZone ? 0.35 : 1);
    }
    if (this.onPulse) this.onPulse(pulse);
    return pulse;
  }

  /** Secondary echo from a resonance crystal: reveals, small noise */
  emitEcho(x, y, radius, timeMs, noise = 0.15) {
    const pulse = this._makePulse(x, y, {
      strength: 'echo', maxRadius: radius, lifespanMs: 1300,
      rgb: this.palette.echo, reveals: true, revealMs: CONFIG.REVEAL_DURATION, kind: 'echo',
    });
    this._pulses.push(pulse);
    if (noise > 0) this.noiseSystem.emitNoise(x, y, noise, 'crystal_echo');
    if (this.audio) this.audio.playCrystal(1.2);
    return pulse;
  }

  /** Misleading echo (The Resonance / Trickster decoy). Reveals nothing. */
  emitFakeEcho(x, y, timeMs, { rgb = null, radius = 120, kind = 'fake', sound = true } = {}) {
    const pulse = this._makePulse(x, y, {
      strength: 'normal', maxRadius: radius, lifespanMs: 1300,
      rgb: rgb || this.palette.fake, reveals: false, revealMs: 0, kind,
    });
    pulse.baseAlpha = 0.75;
    this._pulses.push(pulse);
    if (sound && this.audio) this.audio.playFakeEcho();
    return pulse;
  }

  _makePulse(x, y, o) {
    return {
      id: this._nextId++, x, y,
      strength: o.strength, kind: o.kind,
      maxRadius: o.maxRadius, radius: 0, revealedRadius: 0,
      alpha: 1, baseAlpha: 1, elapsed: 0, lifespanMs: o.lifespanMs,
      rgb: o.rgb, reveals: o.reveals, revealMs: o.revealMs,
      noise: 0, hitCrystals: null,
    };
  }

  /** Mark entities touched by any revealing ring as revealed */
  revealEntities(entities, timeMs) {
    this._revealedEntities.clear();
    for (const pulse of this._pulses) {
      if (!pulse.reveals) continue;
      const r = pulse.radius + 8;
      for (const entity of entities) {
        if (!entity.alive) continue;
        const dx = entity.x - pulse.x, dy = entity.y - pulse.y;
        if (dx * dx + dy * dy <= r * r) {
          if (entity.revealedUntil < timeMs) entity.revealedAt = timeMs;
          this._revealedEntities.add(entity);
          entity.revealedUntil = Math.max(entity.revealedUntil, timeMs + CONFIG.ENEMY_REVEAL);
        }
      }
    }
    return this._revealedEntities;
  }

  getRevealedEntities() { return this._revealedEntities; }
  getCooldown(strength) { return this._cooldowns[strength] || 0; }
  getCooldownFraction(strength) {
    return Math.min(1, (this._cooldowns[strength] || 0) / CONFIG.PULSE_COOLDOWNS[strength]);
  }
  isReady(strength) { return this._cooldowns[strength] <= 0; }

  reset() {
    this._pulses.length = 0;
    for (const k in this._cooldowns) this._cooldowns[k] = 0;
  }

  render(ctx) {
    for (const p of this._pulses) {
      if (p.alpha <= 0.01 || p.radius < 1) continue;
      const a = p.alpha;

      // Main ring (double-stroke for a soft glow)
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      if (!this.reducedEffects) {
        ctx.strokeStyle = `rgba(${p.rgb},${(a * 0.25).toFixed(3)})`;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(${p.rgb},${(a * 0.85).toFixed(3)})`;
      ctx.lineWidth = p.kind === 'fake' ? 1 : 1.5;
      if (p.kind === 'fake') ctx.setLineDash([4, 3]);
      ctx.stroke();
      if (p.kind === 'fake') ctx.setLineDash([]);

      // Trailing echo rings
      if (p.radius > 20 && !this.reducedEffects) {
        for (let k = 1; k <= 2; k++) {
          const tr = p.radius * (1 - k * 0.18);
          ctx.beginPath();
          ctx.arc(p.x, p.y, tr, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${p.rgb},${(a * 0.3 / k).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
  }
}
