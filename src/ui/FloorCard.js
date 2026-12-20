// ============================================================
// ECHO DUNGEON — Floor title card
// ============================================================
import { Screen, h } from './dom.js';
import { STORY } from '../data/story.js';

export class FloorCard extends Screen {
  constructor(root, game) {
    super(root, game, 'floorCard', 'floor-card');
    this._num   = h('div', { class: 'fc-num' });
    this._name  = h('h2', { class: 'fc-name' });
    this._quote = h('p', { class: 'fc-quote' });
    this._obj   = h('p', { class: 'fc-obj' });
    this._cont  = h('p', { class: 'fc-continue' });
    this.el.append(this._num, this._name, this._quote, this._obj, this._cont);

    this._go = () => {
      if (!this.visible || performance.now() - this._shownAt < 900) return;
      this._done();
    };
    this.el.addEventListener('click', this._go);
    this.el.addEventListener('touchend', (e) => { e.preventDefault(); this._go(); });
    document.addEventListener('keydown', (e) => {
      if (this.visible && !e.repeat) this._go();
    });
  }

  onShow({ floorIndex, data, onDone }) {
    this._onDone = onDone;
    this._shownAt = performance.now();
    this._num.textContent  = data.subtitle.toUpperCase();
    this._name.textContent = data.name;
    this._quote.textContent = `“${STORY.floors[floorIndex]?.subtitle || ''}”`;
    this._obj.textContent  = data.challenge;
    this._cont.textContent = this.game.input.usingTouch ? 'Tap to descend' : 'Press any key to descend';
    // Restart CSS animations
    this.el.classList.remove('animate'); void this.el.offsetWidth; this.el.classList.add('animate');
    clearTimeout(this._auto);
    this._auto = setTimeout(() => this.visible && this._done(), 7000);
  }

  _done() {
    clearTimeout(this._auto);
    const cb = this._onDone;
    this._onDone = null;
    if (cb) cb();
  }
}
