// ============================================================
// ECHO DUNGEON — ScoreSystem
// Tracks score, runs, achievements, leaderboard (LocalStorage)
// ============================================================
import { CONFIG } from '../config.js';

const STORAGE_KEY   = 'echoDungeon_scores';
const SETTINGS_KEY  = 'echoDungeon_settings';

export class ScoreSystem {
  constructor() {
    this._runs         = [];
    this._achievements = new Set();
    this._currentRun   = this._blankRun();
    this._settings     = this._defaultSettings();

    this.load();
  }

  _blankRun() {
    return {
      startTime:      Date.now(),
      endTime:        0,
      floors:         0,
      totalNoise:     0,
      enemiesAvoided: 0,
      collectibles:   0,
      deaths:         0,
      score:          0,
      selectedClass:  'scout',
      won:            false,
    };
  }

  _defaultSettings() {
    return {
      shakeEnabled:   true,
      reducedEffects: false,
      pulseColorMode: 'default',
    };
  }

  // ── Current run ──────────────────────────────────────────

  startRun(selectedClass) {
    this._currentRun = this._blankRun();
    this._currentRun.selectedClass = selectedClass;
    this._currentRun.startTime     = Date.now();
  }

  floorCleared(floorNumber) {
    this._currentRun.floors = floorNumber;
    this._currentRun.score += CONFIG.SCORE.FLOOR_CLEAR;
  }

  addNoise(amount) {
    this._currentRun.totalNoise += amount;
  }

  enemyAvoided() {
    this._currentRun.enemiesAvoided++;
    this._currentRun.score += CONFIG.SCORE.ENEMY_AVOID;
  }

  collectibleFound() {
    this._currentRun.collectibles++;
    this._currentRun.score += CONFIG.SCORE.COLLECTIBLE;
  }

  playerDied() {
    this._currentRun.deaths++;
  }

  endRun(won) {
    this._currentRun.endTime = Date.now();
    this._currentRun.won     = won;

    // Time bonus
    const seconds = (this._currentRun.endTime - this._currentRun.startTime) / 1000;
    const timeBonus = won ? Math.floor(CONFIG.SCORE.TIME_BONUS / Math.max(seconds, 1)) : 0;

    // Noise penalty
    const noisePenalty = Math.floor(this._currentRun.totalNoise * CONFIG.SCORE.NOISE_PENALTY);

    this._currentRun.score = Math.max(0, this._currentRun.score + timeBonus - noisePenalty);

    this._runs.push({ ...this._currentRun });
    this._checkAchievements();
    this.save();

    return { ...this._currentRun, timeBonus, noisePenalty, totalSeconds: seconds };
  }

  get currentRun() { return this._currentRun; }

  // ── Leaderboard ──────────────────────────────────────────

  getLeaderboard() {
    return [...this._runs]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  }

  getBestScore() {
    return this._runs.reduce((best, r) => Math.max(best, r.score), 0);
  }

  // ── Achievements ─────────────────────────────────────────

  _checkAchievements() {
    const r = this._currentRun;

    if (r.won) this._unlock('VICTORY', 'The Resonance Silenced', 'Complete the game.');
    if (r.floors >= 1) this._unlock('FLOOR1', 'First Steps', 'Complete Floor 1.');
    if (r.totalNoise < 1 && r.floors >= 1) this._unlock('SILENT', 'Dead Silent', 'Complete a floor with minimal noise.');
    if (r.enemiesAvoided >= 10) this._unlock('GHOST', 'Ghost', 'Avoid 10 enemies in one run.');
    if (r.collectibles >= 5) this._unlock('LORE', 'Lore Keeper', 'Collect 5 notes in one run.');
  }

  _unlock(id, name, desc) {
    if (this._achievements.has(id)) return;
    this._achievements.add(id);
    console.log(`[Achievement] ${name}: ${desc}`);
  }

  getAchievements() {
    return [...this._achievements];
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
        runs:         this._runs.slice(-50),   // keep last 50 runs
        achievements: [...this._achievements],
        settings:     this._settings,
      }));
    } catch {}
  }

  load() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (data.runs)         this._runs         = data.runs;
      if (data.achievements) this._achievements = new Set(data.achievements);
      if (data.settings)     Object.assign(this._settings, data.settings);
    } catch {}
  }

  clearData() {
    this._runs         = [];
    this._achievements = new Set();
    localStorage.removeItem(STORAGE_KEY);
  }
}
