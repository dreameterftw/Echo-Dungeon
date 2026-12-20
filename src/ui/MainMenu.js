// ============================================================
// ECHO DUNGEON — Main menu
// Title rises from darkness over a live sonar background
// (the background itself is rendered by Game on the canvas).
// ============================================================
import { Screen, h } from './dom.js';
import { todayKey } from '../data/dailySeed.js';

export class MainMenu extends Screen {
  constructor(root, game) {
    super(root, game, 'mainMenu', 'menu-screen');
    this._daily = h('span', { class: 'btn-note' });
    this._best  = h('div', { class: 'menu-best' });
    this._demo  = h('div', { class: 'menu-demo hidden' },
      'DEMO MODE — J: quick run · B: boss · X: comedy event');

    this.el.append(
      h('div', { class: 'menu-title-wrap' },
        h('h1', { class: 'menu-title' }, 'ECHO', h('span', {}, 'DUNGEON')),
        h('p', { class: 'menu-tagline' }, 'Sound is your only vision. But the dungeon is listening.'),
      ),
      h('nav', { class: 'menu-buttons' },
        this.button('Play', () => game.openClassSelect({ daily: false }), 'btn-primary'),
        this.button('How to Play', () => game.ui.show('howTo')),
        h('button', {
          class: 'btn',
          onclick: () => { game.audio?.playMenuConfirm(); game.openClassSelect({ daily: true }); },
          onmouseenter: () => game.audio?.playMenuSelect(),
        }, 'Daily Seed ', this._daily),
        this.button('Settings', () => game.ui.show('settings', { back: 'mainMenu' })),
        this.button('Records', () => game.ui.show('records')),
        this.button('Credits', () => game.ui.show('credits')),
      ),
      this._best,
      this._demo,
      h('p', { class: 'menu-footer' }, 'Headphones recommended · Scores are saved locally in this browser'),
    );
  }

  onShow() {
    const key = todayKey();
    const res = this.game.score.getDailyResult(key);
    this._daily.textContent = res ? `· today ${res.score}` : `· ${key}`;
    const best = this.game.score.getBestScore();
    this._best.textContent = best ? `Best score on this device: ${best}` : '';
    this._demo.classList.toggle('hidden', !this.game.demoMode);
  }
}
