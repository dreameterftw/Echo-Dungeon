// ============================================================
// ECHO DUNGEON — Victory screen (story ending + stats)
// ============================================================
import { Screen, h, clear, formatTime } from './dom.js';
import { STORY } from '../data/story.js';
import { renderNewAchievements } from './DeathScreen.js';

export class VictoryScreen extends Screen {
  constructor(root, game) {
    super(root, game, 'victoryScreen', 'overlay-screen victory-screen');
    this._ending = h('div', { class: 'ending-text' });
    this._stats  = h('dl', { class: 'stats' });
    this._score  = h('div', { class: 'final-score' });
    this._extra  = h('div', { class: 'achievements-new' });
    this.el.append(
      h('h2', { class: 'screen-title' }, 'SILENCE'),
      this._ending,
      this._score,
      this._stats,
      this._extra,
      h('nav', { class: 'menu-buttons row' },
        this.button('Play again', () => game.restartRun(), 'btn-primary'),
        this.button('Return home', () => game.toMenu()),
      ),
    );
  }

  onShow(summary) {
    clear(this._ending);
    const gemName = summary.gem ? (summary.gem === 'emerald' ? 'deep green' : 'blood') : null;
    const lines = [...STORY.ending,
      gemName ? STORY.endingGem.replace('{gem}', gemName) : STORY.endingNoGem];
    lines.forEach((line, i) => {
      this._ending.append(h('p', { style: { animationDelay: `${0.4 + i * 1.1}s` } }, line));
    });
    this._score.textContent = `Final score ${summary.score}${summary.isBest ? '  ·  new best on this device' : ''}`;
    clear(this._stats);
    const rows = [
      ['Completion time', formatTime(summary.totalSeconds)],
      ['Floors cleared',  summary.floors],
      ['Total noise',     summary.totalNoise.toFixed(1)],
      ['Enemies avoided', summary.enemiesAvoided],
      ['Notes found',     summary.collectibles],
      ['Time bonus',      `+${summary.timeBonus}`],
      ['Gem',             summary.gem ? `${summary.gem[0].toUpperCase() + summary.gem.slice(1)} +${summary.gemBonus}` : 'left behind'],
      ['Noise penalty',   `-${summary.noisePenalty}`],
    ];
    for (const [k, v] of rows) this._stats.append(h('dt', {}, k), h('dd', {}, String(v)));
    renderNewAchievements(this._extra, summary.newAchievements);
  }
}
