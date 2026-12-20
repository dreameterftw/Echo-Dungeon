// ============================================================
// ECHO DUNGEON — Class selection
// ============================================================
import { Screen, h } from './dom.js';
import { Player }    from '../entities/Player.js';
import { todayKey }  from '../data/dailySeed.js';

export class ClassSelect extends Screen {
  constructor(root, game) {
    super(root, game, 'classSelect', 'menu-screen');
    this._sub = h('p', { class: 'screen-sub' });
    this._cards = h('div', { class: 'class-cards' });
    this._canvases = [];

    for (const c of Player.getAllClasses()) {
      const cv = h('canvas', { width: 48, height: 64, class: 'class-sprite' });
      this._canvases.push({ cv, id: c.id });
      const card = h('button', {
        class: 'class-card',
        style: { '--cls': c.color },
        onclick: () => { game.audio?.playMenuConfirm(); game.startRun(c.id, this._opts); },
        onmouseenter: () => game.audio?.playMenuSelect(),
        onfocus: () => game.audio?.playMenuSelect(),
      },
        h('div', { class: 'class-sprite-wrap' }, h('div', { class: 'class-ring' }), cv),
        h('h3', {}, c.name),
        h('div', { class: 'class-tag' }, c.tag),
        h('p', { class: 'class-desc' }, c.description),
        h('div', { class: 'class-stats' },
          h('span', {}, `Ability [C]: ${c.abilityName}`),
          h('span', {}, `Stones: ${c.stones}`),
        ),
      );
      this._cards.appendChild(card);
    }

    this.el.append(
      h('h2', { class: 'screen-title' }, 'Choose your explorer'),
      this._sub,
      this._cards,
      h('div', { class: 'screen-actions' },
        this.button('Back', () => game.ui.show('mainMenu'))),
    );
  }

  onShow(opts = {}) {
    this._opts = opts;
    this._sub.textContent = opts.daily
      ? `Daily Seed · ${todayKey()} — everyone gets the same dungeon today.`
      : 'Every class changes how you play. None of them make you safe.';
    this._startAnim();
  }

  onHide() { cancelAnimationFrame(this._raf); }

  _startAnim() {
    cancelAnimationFrame(this._raf);
    let frame = 0, last = 0;
    const tick = (t) => {
      if (!this.visible) return;
      if (t - last > 160) {
        last = t; frame = (frame + 1) % 4;
        for (const { cv, id } of this._canvases) {
          const g = cv.getContext('2d');
          g.imageSmoothingEnabled = false;
          g.clearRect(0, 0, cv.width, cv.height);
          const sheet = Player.getSpriteSheet(id);
          const f = [1, 0, 2, 0][frame];
          g.drawImage(sheet, f * 12, 0, 12, 16, 0, 0, 48, 64);
        }
      }
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }
}
