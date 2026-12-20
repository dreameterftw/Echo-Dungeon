// ============================================================
// ECHO DUNGEON — ScoreSystem
// Score, run history, achievements, LOCAL leaderboard, settings.
// Everything is stored in this browser's LocalStorage only.
// ============================================================
import { CONFIG }       from '../config.js';
import { ACHIEVEMENTS } from '../data/achievements.js';

export const GEM_BONUS = 2500;
const STORAGE_KEY = 'echoDungeon_scores';

export class ScoreSystem {
  constructor() {
    this._runs         = [];
    this._achievements = new Set();
    this._daily        = {};    // dateKey -> best run summary
    this._currentRun   = this._blankRun();
    this._settings     = this._defaultSettings();
    this.load();
  }

  _blankRun() {
    return {
      floors:         0,
      totalNoise:     0,
      enemiesAvoided: 0,
      collectibles:   0,
      screams:        0,
      damageTaken:    0,
      quietestFloor:  null,
      score:          0,
      selectedClass:  'scout',
      won:            false,
      daily:          null,
      seed:           0,
      seconds:        0,
      date:           0,
      gem:            null,
      gemBonus:       0,
    };
  }

  _defaultSettings() {
    return {
      shakeEnabled:   true,
      reducedEffects: false,
      pulseColorMode: 'default',
      showFps:        false,
    };
  }

  // ── Current run ──────────────────────────────────────────

  startRun(selectedClass, { seed = 0, daily = null } = {}) {
    this._currentRun = this._blankRun();
    this._currentRun.selectedClass = selectedClass;
    this._currentRun.seed  = seed;
    this._currentRun.daily = daily;
  }

  /** Called when a floor is cleared with that floor's noise */
  floorCleared(floorNumber, floorNoise = 0) {
    const r = this._currentRun;
    r.floors = Math.max(r.floors, floorNumber);
    r.score += CONFIG.SCORE.FLOOR_CLEAR;
    if (r.quietestFloor === null || floorNoise < r.quietestFloor) r.quietestFloor = floorNoise;
  }

  setGem(kind)        { this._currentRun.gem = kind; }

  addNoise(amount)    { this._currentRun.totalNoise += amount; }
  addScream()         { this._currentRun.screams++; }
  addDamage(n = 1)    { this._currentRun.damageTaken += n; }

  enemyAvoided() {
    this._currentRun.enemiesAvoided++;
    this._currentRun.score += CONFIG.SCORE.ENEMY_AVOID;
  }

  collectibleFound() {
    this._currentRun.collectibles++;
    this._currentRun.score += CONFIG.SCORE.COLLECTIBLE;
  }

  /**
   * Finish the run.
   * @param {boolean} won
   * @param {number} seconds game time (excludes pauses)
   * @returns summary incl. timeBonus, noisePenalty, newAchievements
   */
  endRun(won, seconds) {
    const r = this._currentRun;
    r.won = won;
    r.seconds = Math.round(seconds);
    r.date = Date.now();

    const timeBonus    = won ? Math.floor(CONFIG.SCORE.TIME_BONUS * Math.min(2, 900 / Math.max(seconds, 1))) : 0;
    const noisePenalty = Math.floor(r.totalNoise * CONFIG.SCORE.NOISE_PENALTY);
    r.gemBonus = won && r.gem ? GEM_BONUS : 0;
    r.score = Math.max(0, r.score + timeBonus + r.gemBonus - noisePenalty);

    const before = this.getBestScore();
    this._runs.push({ ...r });
    const newAchievements = this._checkAchievements(r);

    if (r.daily) {
      const prev = this._daily[r.daily];
      if (!prev || r.score > prev.score) this._daily[r.daily] = { score: r.score, floors: r.floors, won: r.won };
    }
    this.save();

    return { ...r, timeBonus, noisePenalty, totalSeconds: seconds,
      newAchievements, isBest: r.score > before };
  }

  get currentRun() { return this._currentRun; }

  // ── Leaderboard (local only) ─────────────────────────────

  getLeaderboard() {
    return [...this._runs].sort((a, b) => b.score - a.score).slice(0, 10);
  }

  getBestScore() {
    return this._runs.reduce((best, r) => Math.max(best, r.score), 0);
  }

  getDailyResult(key) { return this._daily[key] || null; }

  // ── Achievements ─────────────────────────────────────────

  _checkAchievements(run) {
    const unlocked = [];
    for (const a of ACHIEVEMENTS) {
      if (this._achievements.has(a.id)) continue;
      try {
        if (a.check(run)) { this._achievements.add(a.id); unlocked.push(a); }
      } catch { /* bad check never breaks the game */ }
    }
    return unlocked;
  }

  getAchievements() {
    return ACHIEVEMENTS.map(a => ({ ...a, unlocked: this._achievements.has(a.id) }));
  }

  // ── Settings ─────────────────────────────────────────────

  get settings() { return this._settings; }

  updateSettings(partial) {
    Object.assign(this._settings, partial);
    this.save();
  }

  // ── Persistence ──────────────────────────────────────────

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        runs:         this._runs.slice(-50),
        achievements: [...this._achievements],
        settings:     this._settings,
        daily:        this._daily,
      }));
    } catch { /* storage full / private mode */ }
  }

  load() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (Array.isArray(data.runs)) this._runs = data.runs;
      if (data.achievements) this._achievements = new Set(data.achievements);
      if (data.settings)     Object.assign(this._settings, data.settings);
      if (data.daily)        this._daily = data.daily;
    } catch { /* corrupted storage -> defaults */ }
  }

  clearData() {
    this._runs = [];
    this._achievements = new Set();
    this._daily = {};
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    this.save();
  }
}
