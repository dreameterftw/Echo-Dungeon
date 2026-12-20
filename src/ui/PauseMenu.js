// ============================================================
// ECHO DUNGEON — Pause menu
// ============================================================
import { Screen, h } from './dom.js';

export class PauseMenu extends Screen {
  constructor(root, game) {
    super(root, game, 'pauseMenu', 'overlay-screen');
    this._info = h('p', { class: 'screen-sub' });
    this.el.append(
      h('h2', { class: 'screen-title' }, 'Paused'),
      this._info,
      h('nav', { class: 'menu-buttons' },
        this.button('Resume', () => game.resume(), 'btn-primary'),
        this.button('Restart floor', () => game.restartFloor()),
        this.button('Restart run', () => game.restartRun()),
        this.button('Settings', () => game.ui.show('settings', { back: 'pauseMenu' })),
        this.button('Return to menu', () => game.toMenu()),
      ),
      h('p', { class: 'menu-footer' }, 'Esc / P to resume'),
    );
  }

  onShow() {
    const g = this.game;
    this._info.textContent = `${g.floors.floorData.subtitle} · ${g.floors.floorData.name} — ${g.objectiveText}`;
  }
}
