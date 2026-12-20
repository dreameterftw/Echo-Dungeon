// ============================================================
// ECHO DUNGEON — Key forge puzzle
// The key was broken into fragments. Each fragment's right
// edge has a tab; the next fragment's left edge has the
// matching notch. The bow (ring) starts the key, the teeth
// end it. Place them in order and forge.
// ============================================================
import { Screen, h, clear } from './dom.js';

// Tab profiles: depth (0..5 px) per row of the 6-row shaft
export const EDGE_SHAPES = {
  square: [0, 5, 5, 5, 5, 0],
  double: [5, 5, 0, 0, 5, 5],
  step:   [5, 5, 5, 2, 2, 2],
  slant:  [1, 2, 3, 4, 5, 5],
  vee:    [5, 3, 1, 1, 3, 5],
  round:  [2, 4, 5, 5, 4, 2],
};

const PW = 48, PH = 18, SHAFT_Y = 6, DEPTH = 5;

/** Draw one key fragment onto a small canvas */
export function drawFragment(canvas, piece) {
  canvas.width = PW; canvas.height = PH;
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, PW, PH);
  const gold = '#F5C842', dark = '#B8862B', hi = '#FFF2B0';
  const px = (x, y, col = gold) => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };

  const left0 = 4, bodyStart = left0 + DEPTH, bodyEnd = 40;
  // Shaft body
  for (let r = 0; r < 6; r++) {
    for (let x = bodyStart; x <= bodyEnd; x++) px(x, SHAFT_Y + r, r === 5 ? dark : r === 0 ? hi : gold);
  }
  // Left edge
  if (piece.left === 'bow') {
    for (let y = 0; y < PH; y++) {
      for (let x = 0; x < 16; x++) {
        const d = Math.hypot(x - 7, y - 8.5);
        if (d <= 7.5 && d >= 3.5) px(x, y, d > 6.5 ? dark : gold);
      }
    }
    px(5, 4, hi); px(4, 5, hi);
  } else {
    // Notch: inverse of the matching tab profile
    const prof = EDGE_SHAPES[piece.left];
    for (let r = 0; r < 6; r++) {
      for (let x = left0 + prof[r]; x < bodyStart; x++) px(x, SHAFT_Y + r, r === 5 ? dark : gold);
    }
  }
  // Right edge
  if (piece.right === 'teeth') {
    for (let r = 0; r < 6; r++) for (let x = bodyEnd + 1; x <= 45; x++) px(x, SHAFT_Y + r, r === 5 ? dark : gold);
    const teeth = [[33, 3], [37, 5], [41, 2], [44, 4]];
    for (const [x, len] of teeth) for (let y = 0; y < len; y++) { px(x, SHAFT_Y + 6 + y, dark); px(x + 1, SHAFT_Y + 6 + y); }
  } else {
    const prof = EDGE_SHAPES[piece.right];
    for (let r = 0; r < 6; r++) {
      for (let x = 0; x < prof[r]; x++) px(bodyEnd + 1 + x, SHAFT_Y + r, r === 5 ? dark : gold);
    }
  }
  // Engraving
  c.fillStyle = 'rgba(90,60,20,0.6)';
  c.fillRect(bodyStart + 6 + (piece.id * 5) % 18, SHAFT_Y + 2, 3, 1);
}

export class KeyForge extends Screen {
  constructor(root, game) {
    super(root, game, 'keyForge', 'overlay-screen forge-screen');
    this._slots = h('div', { class: 'forge-slots' });
    this._tray  = h('div', { class: 'forge-tray' });
    this._msg   = h('p', { class: 'forge-msg' });
    this._forgeBtn = h('button', { class: 'btn btn-primary', disabled: true,
      onclick: () => this._forge() }, 'Forge the key');
    this.el.append(
      h('h2', { class: 'screen-title' }, 'THE BROKEN KEY'),
      h('p', { class: 'screen-sub' },
        'Join the fragments in order: the ring first, the teeth last. ',
        'Every tab must fit the notch of the next piece. A wrong fit will ring out through the dark.'),
      this._slots,
      this._msg,
      h('div', { class: 'forge-label' }, 'Fragments'),
      this._tray,
      h('nav', { class: 'menu-buttons row' },
        this._forgeBtn,
        this.button('Clear', () => this._clearAll()),
        this.button('Step back', () => this._close(null)),
      ),
      h('p', { class: 'dim forge-keys' }, 'Keys: 1–9 place a fragment · Backspace removes the last · Enter forges · Esc steps back'),
    );

    document.addEventListener('keydown', (e) => {
      if (!this.visible || e.repeat) return;
      if (e.key === 'Escape') { e.preventDefault(); this._close(null); return; }
      if (e.key === 'Enter' && !this._forgeBtn.disabled) { e.preventDefault(); this._forge(); return; }
      if (e.key === 'Backspace') { e.preventDefault(); this._removeLast(); return; }
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= this._pieces.length) {
        const p = this._trayOrder[n - 1];
        if (p && !this._placed.includes(p)) this._place(p);
      }
    });
  }

  /** data: { pieces: [{id,left,right}] in tray order, total, onResult(ok|null) } */
  onShow(data) {
    this._pieces = data.pieces;
    this._trayOrder = data.pieces.slice();
    this._onResult = data.onResult;
    this._placed = [];
    this._msg.textContent = data.message || '';
    this._render();
  }

  _place(p) {
    if (this._placed.length >= this._pieces.length) return;
    this._placed.push(p);
    this.game.audio?.playMenuSelect();
    this._render();
  }

  _removeAt(i) {
    this._placed.splice(i, 1);
    this.game.audio?.playMenuSelect();
    this._render();
  }

  _removeLast() { if (this._placed.length) this._removeAt(this._placed.length - 1); }
  _clearAll() { this._placed = []; this._render(); }

  _render() {
    clear(this._slots);
    for (let i = 0; i < this._pieces.length; i++) {
      const p = this._placed[i];
      if (p) {
        const cv = h('canvas', { class: 'frag' });
        drawFragment(cv, p);
        this._slots.append(h('button', { class: 'forge-slot filled', 'aria-label': `Slot ${i + 1}: remove fragment`,
          onclick: () => this._removeAt(i) }, cv));
      } else {
        this._slots.append(h('div', { class: 'forge-slot' }, h('span', {}, String(i + 1))));
      }
    }
    clear(this._tray);
    this._trayOrder.forEach((p, i) => {
      const used = this._placed.includes(p);
      const cv = h('canvas', { class: 'frag' });
      drawFragment(cv, p);
      this._tray.append(h('button', {
        class: `forge-piece${used ? ' used' : ''}`, disabled: used,
        'aria-label': `Fragment ${i + 1}`, 'data-piece': String(p.id),
        onclick: () => this._place(p),
      }, h('span', { class: 'forge-num' }, String(i + 1)), cv));
    });
    this._forgeBtn.disabled = this._placed.length !== this._pieces.length;
  }

  _forge() {
    const ok = this._placed.every((p, i) => p.id === i);
    this._close(ok);
  }

  _close(result) {
    const cb = this._onResult;
    this._onResult = null;
    cb?.(result);
  }
}
