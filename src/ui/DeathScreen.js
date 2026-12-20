// ============================================================
// ECHO DUNGEON — Death screen
// ============================================================
import { Screen, h, clear, formatTime } from './dom.js';

export class DeathScreen extends Screen {
  constructor(root, game) {
    super(root, game, 'deathScreen', 'overlay-screen death-screen');
    this._stats = h('dl', { class: 'stats' });
    this._extra = h('div', { class: 'achievements-new' });
    this.el.append(
      h('h2', { class: 'screen-title danger glitch' }, 'YOU WERE HEARD.'),
      this._stats,
      this._extra,
      h('nav', { class: 'menu-buttons row' },
        this.button('Retry', () => game.restartRun(), 'btn-primary'),
        this.button('Return home', () => game.toMenu()),
      ),
    );
  }

  onShow(summary) {
    clear(this._stats);
    const rows = [
      ['Time survived',     formatTime(summary.totalSeconds)],
      ['Floors completed',  summary.floors],
      ['Total noise',       summary.totalNoise.toFixed(1)],
      ['Enemies avoided',   summary.enemiesAvoided],
      ['Notes found',       summary.collectibles],
      ['Score',             summary.score],
    ];
    for (const [k, v] of rows) this._stats.append(h('dt', {}, k), h('dd', {}, String(v)));
    renderNewAchievements(this._extra, summary.newAchievements);
  }
}

export function renderNewAchievements(el, list) {
  clear(el);
  if (!list || !list.length) return;
  el.append(h('div', { class: 'ach-title' }, 'Achievement unlocked'));
  for (const a of list) el.append(h('div', { class: 'ach' }, h('b', {}, a.name), ' — ', a.desc));
}
