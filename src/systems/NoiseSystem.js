// ============================================================
// ECHO DUNGEON — NoiseSystem
// Noise events carry a distance proportional to their intensity:
//   audible radius = intensity * NOISE_RANGE * hearingMult
// so a whisper only reaches nearby creatures while a scream
// carries across rooms.
// ============================================================
import { CONFIG } from '../config.js';

// Sources that are not the player's fault (excluded from the run's noise total)
const ENVIRONMENT_SOURCES = new Set(['boss_echo', 'screamer', 'misleading', 'collapse', 'gem']);
// Sources that come from the player's own body (amplified while carrying the gem)
const PLAYER_SOURCES = new Set(['footstep', 'pulse_whisper', 'pulse_normal', 'pulse_scream',
  'door', 'chest', 'lever', 'forge', 'gate', 'gem', 'pickup']);
const SOURCE_WEIGHT = { footstep: 0.1 };

export class NoiseSystem {
  constructor() {
    this._events     = [];   // { x, y, intensity, source, age, maxAge, id }
    this._totalNoise = 0;
    this._noiseLevel = 0;
    this._nextId     = 1;
    /** Hearing-range multiplier for player-made sounds (the gem raises it) */
    this.playerNoiseMult = 1;
  }

  /**
   * Emit a noise event at world position.
   * @param {number} intensity 0..1
   * @param {string} source e.g. 'pulse_normal', 'footstep', 'stone'
   */
  emitNoise(x, y, intensity, source = 'unknown') {
    if (intensity <= 0) return null;
    const maxAge = 1500 + intensity * 2500;
    const rangeMult = PLAYER_SOURCES.has(source) ? this.playerNoiseMult : 1;
    const ev = { x, y, intensity, source, age: 0, maxAge, id: this._nextId++, rangeMult };
    this._events.push(ev);
    if (!ENVIRONMENT_SOURCES.has(source)) {
      this._totalNoise += intensity * (SOURCE_WEIGHT[source] ?? 1);
      this._noiseLevel = Math.min(1, this._noiseLevel + intensity * 0.5);
    }
    return ev;
  }

  // Contract alias
  emit(position, intensity, source) {
    return this.emitNoise(position.x, position.y, intensity, source);
  }

  update(dt) {
    for (let i = this._events.length - 1; i >= 0; i--) {
      const e = this._events[i];
      e.age += dt;
      if (e.age >= e.maxAge) this._events.splice(i, 1);
    }
    this._noiseLevel = Math.max(0, this._noiseLevel - CONFIG.NOISE_DECAY * dt);
  }

  /** Is event audible from (wx,wy) for a creature with hearing radius `hearRadius`? */
  _audible(e, wx, wy, hearRadius) {
    const range = e.intensity * CONFIG.NOISE_RANGE * (hearRadius / 200) * (e.rangeMult || 1);
    const dx = e.x - wx, dy = e.y - wy;
    return dx * dx + dy * dy <= range * range;
  }

  /** Events audible from a position */
  getEventsNear(wx, wy, hearRadius) {
    return this._events.filter(e => this._audible(e, wx, wy, hearRadius));
  }

  /** Loudest audible event (fresh events preferred) */
  getMostIntenseNear(wx, wy, hearRadius) {
    let best = null, bestScore = 0;
    for (const e of this._events) {
      if (!this._audible(e, wx, wy, hearRadius)) continue;
      const score = e.intensity * (1 - 0.5 * e.age / e.maxAge);
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  getRecentNoiseEvents() { return this._events; }
  get recentEvents()  { return this._events; }
  get totalNoise()    { return this._totalNoise; }
  get currentLevel()  { return this._noiseLevel; }

  reset() {
    this._events     = [];
    this._totalNoise = 0;
    this._noiseLevel = 0;
  }
}
