// ============================================================
// ECHO DUNGEON — The last door: speak her name
// ============================================================
import { Screen, h } from './dom.js';
import { STORY } from '../data/story.js';

export class NameGate extends Screen {
  constructor(root, game) {
    super(root, game, 'nameGate', 'overlay-screen gate-screen');
    this._input = h('input', {
      type: 'text', class: 'gate-input', maxlength: '20', autocomplete: 'off',
      autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Name', 'data-autofocus': '',
      placeholder: '· · · ·',
    });
    this._msg  = h('p', { class: 'gate-msg' });
    this._hint = h('p', { class: 'gate-hint hidden' });
    const form = h('form', { class: 'gate-form', onsubmit: (e) => { e.preventDefault(); this._submit(); } },
      this._input,
      h('nav', { class: 'menu-buttons row' },
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Speak'),
        h('button', { class: 'btn', type: 'button', onclick: () => this._close(null) }, 'Step back'),
      ),
    );
    this.el.append(
      h('h2', { class: 'screen-title c-gold' }, STORY.gate.title),
      ...STORY.gate.lines.map((l, i) => h('p', { class: i === STORY.gate.lines.length - 1 ? 'gate-question' : 'screen-sub' }, l)),
      form,
      this._msg,
      this._hint,
    );
    this._input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); this._close(null); }
    });
  }

  /** data: { attempts, onSubmit(name) } */
  onShow(data) {
    this._onSubmit = data.onSubmit;
    this._input.value = '';
    this._msg.textContent = data.attempts ? STORY.gate.wrong : '';
    this._hint.textContent = STORY.gate.hint;
    this._hint.classList.toggle('hidden', (data.attempts || 0) < 2);
  }

  _submit() {
    const v = this._input.value.trim();
    if (!v) { this._input.focus(); return; }
    this._close(v);
  }

  _close(value) {
    const cb = this._onSubmit;
    this._onSubmit = null;
    this._input.blur();
    cb?.(value);
  }
}
