// ============================================================
// ECHO DUNGEON — NoiseSystem
// Tracks noise events and total noise generated
// ============================================================
import { CONFIG } from '../config.js';

export class NoiseSystem {
  constructor() {
    this._events     = [];   // { x, y, intensity, source, age, maxAge }
    this._totalNoise = 0;
    this._noiseLevel = 0;    // current 0-1 ambient level
  }

  /**
   * Emit a noise event at world position.
   * @param {number} x
   * @param {number} y
   * @param {number} intensity - 0 to 1
   * @param {string} source    - e.g. 'pulse_normal', 'footstep', 'stone'
   */
  emitNoise(x, y, intensity, source = 'unknown') {
    const maxAge = 3000 + intensity * 2000;
    this._events.push({ x, y, intensity, source, age: 0, maxAge });
    this._totalNoise += intensity;
    this._noiseLevel = Math.min(1, this._noiseLevel + intensity * 0.4);
  }

  update(dt) {
    // Age events
    for (let i = this._events.length - 1; i >= 0; i--) {
      this._events[i].age += dt;
      if (this._events[i].age >= this._events[i].maxAge) {
        this._events.splice(i, 1);
      }
    }

    // Decay global noise level
    this._noiseLevel = Math.max(0, this._noiseLevel - CONFIG.NOISE_DECAY * dt);
  }

  /** Get events within a radius of a position */
  getEventsNear(wx, wy, radius) {
    return this._events.filter(e => {
      const dx = e.x - wx;
      const dy = e.y - wy;
      return dx * dx + dy * dy <= radius * radius;
    });
  }

  /** Most intense recent event within radius */
  getMostIntenseNear(wx, wy, radius) {
    const nearby = this.getEventsNear(wx, wy, radius);
    if (!nearby.length) return null;
    return nearby.reduce((best, e) => e.intensity > best.intensity ? e : best, nearby[0]);
  }

  get recentEvents()  { return this._events; }
  get totalNoise()    { return this._totalNoise; }
  get currentLevel()  { return this._noiseLevel; }

  reset() {
    this._events     = [];
    this._totalNoise = 0;
    this._noiseLevel = 0;
  }
}
