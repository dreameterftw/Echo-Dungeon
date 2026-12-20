// ============================================================
// ECHO DUNGEON — Intro cutscene
// Procedural pixel-art scenes (no assets) + typewriter text.
// Click / tap / Enter advances, Esc or "Skip" ends it.
// ============================================================
import { Screen, h } from './dom.js';
import { STORY } from '../data/story.js';

const CW = 320, CH = 180;
const CHAR_MS = 32;

/** Tiny deterministic RNG so scenes look the same every time */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 0x100000000; };
}

export class Cutscene extends Screen {
  constructor(root, game) {
    super(root, game, 'cutscene', 'cutscene-screen');
    this.canvas = h('canvas', { class: 'cs-canvas', width: CW, height: CH, 'aria-hidden': 'true' });
    this.ctx = this.canvas.getContext('2d');
    this._bigName = h('div', { class: 'cs-bigname hidden' }, STORY.wife.toUpperCase());
    this._text = h('p', { class: 'cs-text', 'aria-live': 'polite' });
    this._cont = h('div', { class: 'cs-continue' });
    this._dots = h('div', { class: 'cs-dots' });
    const skip = h('button', { class: 'btn btn-small cs-skip', 'data-autofocus': '',
      onclick: (e) => { e.stopPropagation(); this._finish(); } }, 'Skip ›');

    this.el.append(
      h('div', { class: 'cs-stage' }, this.canvas, this._bigName),
      h('div', { class: 'cs-box' }, this._text, h('div', { class: 'cs-foot' }, this._dots, this._cont)),
      skip,
    );

    this.el.addEventListener('click', () => this._advance());
    document.addEventListener('keydown', (e) => {
      if (!this.visible || e.repeat) return;
      if (e.key === 'Escape') { this._finish(); return; }
      if (e.key === 'Tab') return;
      e.preventDefault();
      this._advance();
    });

    this._rock = this._makeRockTexture();
    this._gems = this._makeGems();
    this._cave = this._makeCaveOutline();
  }

  /** data: { scenes (defaults to the intro), onDone } */
  onShow({ onDone, scenes } = {}) {
    this._onDone = onDone;
    this._scenes = scenes || STORY.cutscene;
    this._scene = 0;
    this._line  = 0;
    this._startScene();
    this._cont.textContent = this.game.input.usingTouch ? 'tap ▸' : 'click / enter ▸';
    this._last = performance.now();
    cancelAnimationFrame(this._raf);
    const loop = (now) => {
      if (!this.visible) return;
      this._tick(now);
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  onHide() { cancelAnimationFrame(this._raf); }

  get sceneName() { return this._scenes?.[this._scene]?.scene; }
  get sceneData() { return this._scenes?.[this._scene] || {}; }

  _startScene() {
    this._sceneStart = performance.now();
    this._line = 0;
    this._typeStart = performance.now();
    this._sfxFired = new Set();
    const showName = this.sceneName === 'name' || this.sceneData.variant === 'name';
    this._bigName.classList.toggle('hidden', !showName);
    this._bigName.classList.toggle('glitch', this.sceneData.variant === 'name');
    this._bigName.classList.remove('show');
    clearTimeout(this._nameT);
    if (showName) this._nameT = setTimeout(() => this._bigName.classList.add('show'), 700);
    this._dots.textContent = this._scenes.map((_, i) => i === this._scene ? '●' : '○').join(' ');
    this._renderText();
  }

  get _fullLine() { return this._scenes[this._scene]?.lines[this._line] || ''; }

  get _typed() {
    const n = Math.floor((performance.now() - this._typeStart) / CHAR_MS);
    return Math.min(this._fullLine.length, n);
  }

  _renderText() {
    const full = this._fullLine;
    const n = this._typed;
    // Previous lines of the scene stay visible, dimmed
    const prev = this._scenes[this._scene].lines.slice(Math.max(0, this._line - 1), this._line);
    this._text.innerHTML = '';
    for (const p of prev) this._text.append(h('span', { class: 'cs-prev' }, p), h('br'));
    this._text.append(h('span', {}, full.slice(0, n)));
    if (n < full.length) this._text.append(h('span', { class: 'cs-caret' }, '▌'));
    this._cont.classList.toggle('ready', n >= full.length);
  }

  _advance() {
    if (!this.visible) return;
    if (this._typed < this._fullLine.length) {
      this._typeStart = -1e9;                 // finish the line instantly
      this._renderText();
      return;
    }
    const scene = this._scenes[this._scene];
    if (this._line < scene.lines.length - 1) {
      this._line++;
      this._typeStart = performance.now();
      this.game.audio?.playMenuSelect();
      this._renderText();
      return;
    }
    if (this._scene < this._scenes.length - 1) {
      this._scene++;
      this.game.audio?.playMenuConfirm();
      this._startScene();
      return;
    }
    this._finish();
  }

  _finish() {
    if (!this.visible) return;
    clearTimeout(this._nameT);
    const cb = this._onDone;
    this._onDone = null;
    this.hide();
    cb?.();
  }

  // ── Drawing ─────────────────────────────────────────────
  _tick(now) {
    const t = now - this._sceneStart;
    if (this._lastTyped !== this._typed + ':' + this._line) {
      this._lastTyped = this._typed + ':' + this._line;
      this._renderText();
    }
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#05060A';
    c.fillRect(0, 0, CW, CH);
    switch (this.sceneName) {
      case 'cottage':  this._drawCottage(c, t); break;
      case 'name':     this._drawName(c, t); break;
      case 'mine':     this._drawMine(c, t, 0); break;
      case 'collapse': this._drawCollapse(c, t); break;
      case 'dark':     this._drawDark(c, t); break;
      case 'memory':   this._drawMemory(c, t, this.sceneData); break;
    }
    // Letterbox grain
    c.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < CH; y += 4) c.fillRect(0, y, CW, 1);
  }

  _sfx(key, at, t, fn) {
    if (t >= at && !this._sfxFired.has(key)) { this._sfxFired.add(key); fn(); }
  }

  /** Elias: 7x13 sprite, lantern in hand, pickaxe over shoulder */
  _drawElias(c, x, y, frame = 0, swing = -1) {
    x = Math.round(x); y = Math.round(y);
    const f = (col, px, py, w = 1, hh = 1) => { c.fillStyle = col; c.fillRect(x + px, y + py, w, hh); };
    f('#3B2A1A', 1, 0, 5, 2);           // hat brim + crown
    f('#4E3922', 2, -1, 3, 1);
    f('#D9A877', 2, 2, 3, 2);           // face
    f('#1A1A1A', 4, 2, 1, 1);           // eye
    f('#5A4B3A', 1, 4, 5, 5);           // coat
    f('#3D3226', 1, 8, 5, 1);           // belt
    const leg = frame % 2;
    f('#2B2620', 1 + leg, 9, 2, 4);
    f('#2B2620', 4 - leg, 9, 2, 4);
    if (swing < 0) {
      // pickaxe on shoulder
      f('#7A5A33', 0, 1, 1, 6);
      f('#9AA3AD', -2, 0, 4, 1);
    } else {
      // swinging pickaxe (two poses)
      if (swing === 0) { f('#7A5A33', 6, 0, 1, 6); f('#9AA3AD', 4, -1, 5, 1); }
      else             { f('#7A5A33', 6, 5, 6, 1); f('#9AA3AD', 11, 3, 1, 5); }
    }
  }

  _drawLanternGlow(c, x, y, r, a = 0.5) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,200,110,${a})`);
    g.addColorStop(0.4, `rgba(255,160,60,${a * 0.35})`);
    g.addColorStop(1, 'rgba(255,140,40,0)');
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.globalCompositeOperation = 'source-over';
  }

  _drawCottage(c, t) {
    // Sky bands
    const sky = ['#070A18', '#0A0F22', '#0D142B', '#111A34', '#16203D', '#1B2644'];
    sky.forEach((col, i) => { c.fillStyle = col; c.fillRect(0, i * 22, CW, 22); });
    // Stars
    const r = rng(7);
    for (let i = 0; i < 60; i++) {
      const sx = Math.floor(r() * CW), sy = Math.floor(r() * 110), ph = r() * 6;
      const tw = Math.sin(t / 400 + ph) > 0.6;
      c.fillStyle = tw ? '#FFFFFF' : '#7A8FA6';
      c.fillRect(sx, sy, 1, 1);
    }
    // Moon
    c.fillStyle = '#E8EDF5'; c.beginPath(); c.arc(262, 32, 11, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#C9D2DE'; c.fillRect(258, 28, 3, 3); c.fillRect(265, 36, 2, 2);
    // Mountains with the mine mouth
    c.fillStyle = '#0E1526';
    for (let x = 0; x < CW; x++) {
      const hgt = 60 + Math.sin(x / 37) * 14 + Math.sin(x / 13 + 1) * 5 + (x > 220 ? (x - 220) * 0.35 : 0);
      c.fillRect(x, CH - hgt - 30, 1, hgt + 30);
    }
    c.fillStyle = '#05070B'; c.fillRect(286, 112, 12, 14);   // mine entrance
    c.fillStyle = '#5A4128'; c.fillRect(284, 110, 16, 2); c.fillRect(284, 110, 2, 16); c.fillRect(298, 110, 2, 16);
    // Ground
    c.fillStyle = '#0B120E'; c.fillRect(0, 142, CW, 38);
    c.fillStyle = '#121C15';
    for (let x = 0; x < CW; x += 3) c.fillRect(x, 142 + ((x * 7) % 3), 1, 2);
    // Path
    c.fillStyle = '#1C1A16';
    for (let x = 120; x < 300; x++) c.fillRect(x, 146 - Math.floor((x - 120) * 0.1), 1, 3);
    // Cottage
    c.fillStyle = '#2E2219'; c.fillRect(48, 108, 64, 36);
    c.fillStyle = '#3A2B1F'; for (let y = 110; y < 144; y += 4) c.fillRect(48, y, 64, 1);
    c.fillStyle = '#1A110B';
    for (let i = 0; i < 22; i++) c.fillRect(44 + i, 108 - i, 72 - i * 2, 1);   // roof
    c.fillStyle = '#2B1A10'; c.fillRect(94, 82, 6, 16);   // chimney
    // Smoke
    for (let i = 0; i < 5; i++) {
      const k = ((t / 1800) + i / 5) % 1;
      c.fillStyle = `rgba(120,130,150,${(0.35 * (1 - k)).toFixed(2)})`;
      c.fillRect(Math.round(96 + Math.sin(k * 6 + i) * 4 + k * 10), Math.round(80 - k * 50), 3 + Math.floor(k * 4), 3);
    }
    // Lit window + open door with Lena
    c.fillStyle = '#F5C842'; c.fillRect(58, 118, 10, 8);
    c.fillStyle = '#B8862B'; c.fillRect(62, 118, 1, 8); c.fillRect(58, 121, 10, 1);
    c.fillStyle = '#FFD98A'; c.fillRect(86, 120, 12, 24);
    // Lena silhouette in the doorway, waving
    c.fillStyle = '#2A1A22';
    c.fillRect(90, 124, 4, 4);                 // head
    c.fillRect(89, 128, 6, 8);                 // dress
    c.fillRect(88, 136, 8, 8);
    c.fillRect(87, 125, 2, 1);                 // hair
    const wave = Math.floor(t / 350) % 2;
    c.fillRect(95, wave ? 124 : 127, 1, 4);    // waving arm
    this._drawLanternGlow(c, 92, 132, 40, 0.35);
    this._drawLanternGlow(c, 63, 122, 26, 0.3);
    // Elias walking toward the mine
    const ex = Math.min(230, 128 + t * 0.018);
    const ey = 131 - Math.floor((ex - 120) * 0.1);
    this._drawElias(c, ex, ey, Math.floor(t / 220));
    c.fillStyle = '#F5C842'; c.fillRect(Math.round(ex) + 6, ey + 7, 2, 2);   // lantern
    this._drawLanternGlow(c, ex + 7, ey + 8, 22, 0.45);
  }

  _drawName(c, t) {
    // Close-up: a lantern held between two hands
    const flick = 0.85 + 0.15 * Math.sin(t / 90) * Math.sin(t / 37);
    const cx = 160, cy = 86;
    this._drawLanternGlow(c, cx, cy, 110 * flick, 0.55);
    // Lantern body
    c.fillStyle = '#2A2F38'; c.fillRect(cx - 14, cy - 30, 28, 6);
    c.fillStyle = '#3A414C'; c.fillRect(cx - 6, cy - 38, 12, 8);
    c.fillStyle = '#05070B'; c.fillRect(cx - 3, cy - 36, 6, 4);
    c.fillStyle = 'rgba(255,214,140,0.9)'; c.fillRect(cx - 12, cy - 24, 24, 34);
    c.fillStyle = '#2A2F38';
    c.fillRect(cx - 14, cy - 24, 2, 36); c.fillRect(cx + 12, cy - 24, 2, 36);
    c.fillRect(cx - 14, cy + 10, 28, 5);
    // Flame
    const fh = 10 + Math.floor(3 * Math.sin(t / 70));
    c.fillStyle = '#FF8A3D'; c.fillRect(cx - 3, cy - 6, 6, fh);
    c.fillStyle = '#FFF2B0'; c.fillRect(cx - 1, cy - 3, 2, fh - 4);
    // Her hand (left) and his hand (right)
    c.fillStyle = '#C99470';
    c.fillRect(cx - 40, cy - 6, 26, 10); c.fillRect(cx - 18, cy - 10, 5, 6);
    c.fillStyle = '#B27E5C'; c.fillRect(cx - 40, cy + 2, 26, 2);
    c.fillStyle = '#7A5A43';
    c.fillRect(cx + 14, cy, 24, 11); c.fillRect(cx + 13, cy - 3, 4, 5);
    // Ring on her finger
    c.fillStyle = '#F5C842'; c.fillRect(cx - 20, cy - 6, 2, 10);
  }

  _makeRockTexture() {
    const cv = document.createElement('canvas');
    cv.width = CW; cv.height = CH;
    const c = cv.getContext('2d');
    const r = rng(1337);
    const cols = ['#1C1A1E', '#221F24', '#28242A', '#191719', '#2E2A30'];
    for (let y = 0; y < CH; y += 2) {
      for (let x = 0; x < CW; x += 2) {
        c.fillStyle = cols[Math.floor(r() * cols.length)];
        c.fillRect(x, y, 2, 2);
      }
    }
    // Strata
    c.fillStyle = 'rgba(80,60,50,0.25)';
    for (let i = 0; i < 9; i++) {
      const y0 = 10 + i * 18 + Math.floor(r() * 6);
      for (let x = 0; x < CW; x++) c.fillRect(x, y0 + Math.round(Math.sin(x / 20 + i) * 3), 1, 1);
    }
    return cv;
  }

  _makeGems() {
    const r = rng(99);
    const gems = [];
    for (let i = 0; i < 16; i++) {
      gems.push({ x: 20 + Math.floor(r() * 280), y: 14 + Math.floor(r() * 90),
        ruby: r() < 0.5, ph: r() * 3000 });
    }
    return gems;
  }

  _drawMine(c, t, shake) {
    c.drawImage(this._rock, 0, 0);
    // Tunnel floor + rails
    c.fillStyle = '#121014'; c.fillRect(0, 140, CW, 40);
    c.fillStyle = '#3A2A1C';
    for (let x = 4; x < CW; x += 14) c.fillRect(x, 150, 8, 3);
    c.fillStyle = '#6E7681'; c.fillRect(0, 148, CW, 1); c.fillRect(0, 154, CW, 1);
    // Support beams
    c.fillStyle = '#4A3420';
    c.fillRect(36, 20, 8, 122); c.fillRect(276, 20, 8, 122); c.fillRect(30, 16, 260, 8);
    c.fillStyle = '#5E4329'; c.fillRect(36, 20, 2, 122); c.fillRect(276, 20, 2, 122); c.fillRect(30, 16, 260, 2);
    // Gems in the walls
    for (const g of this._gems) {
      const [d, m, l] = g.ruby ? ['#7A0E22', '#D2233F', '#FF8FA0'] : ['#0B5C3A', '#1FB86E', '#9CFFCB'];
      c.fillStyle = d; c.fillRect(g.x - 2, g.y - 1, 5, 3);
      c.fillStyle = m; c.fillRect(g.x - 1, g.y - 2, 3, 3);
      c.fillStyle = l; c.fillRect(g.x - 1, g.y - 2, 1, 1);
      if (((t + g.ph) % 2400) < 220) {
        c.fillStyle = '#FFFFFF';
        c.fillRect(g.x, g.y - 5, 1, 3); c.fillRect(g.x - 1, g.y - 4, 3, 1);
      }
    }
    // Elias chipping at the wall, lantern on the ground
    const swing = Math.floor(t / 380) % 2;
    c.save(); c.translate(146, 114); c.scale(2, 2);
    this._drawElias(c, 0, 0, 0, swing);
    c.restore();
    c.fillStyle = '#2A2F38'; c.fillRect(132, 136, 6, 6);
    c.fillStyle = '#F5C842'; c.fillRect(133, 137, 4, 4);
    // Darkness falls off away from the lantern
    const g = c.createRadialGradient(140, 130, 20, 140, 120, 220);
    g.addColorStop(0, 'rgba(5,6,10,0)');
    g.addColorStop(1, 'rgba(5,6,10,0.92)');
    c.fillStyle = g; c.fillRect(0, 0, CW, CH);
    this._drawLanternGlow(c, 135, 138, 70 + Math.sin(t / 90) * 3, 0.45);
  }

  _drawCollapse(c, t) {
    const audio = this.game.audio;
    this._sfx('strike', 150, t, () => audio?.playRockImpact?.(0.7));
    this._sfx('rumble', 500, t, () => audio?.playTremor?.(1));
    this._sfx('crash1', 1500, t, () => audio?.playRockImpact?.(1));
    this._sfx('crash2', 2300, t, () => audio?.playRockImpact?.(1));
    const mag = Math.min(4, t / 400) * (t < 4500 ? 1 : 0.3);
    const ox = Math.round((Math.random() - 0.5) * mag * 2), oy = Math.round((Math.random() - 0.5) * mag * 2);
    c.save();
    c.translate(ox, oy);
    this._drawMine(c, t, mag);
    // Falling rocks
    const r = rng(4242);
    for (let i = 0; i < 26; i++) {
      const start = 300 + r() * 3200, x = 10 + r() * 300, s = 2 + Math.floor(r() * 4), v = 0.09 + r() * 0.08;
      const k = t - start;
      if (k < 0) continue;
      const y = -10 + k * v;
      if (y > 150) {
        c.fillStyle = '#2B2622'; c.fillRect(Math.round(x) - s, 146 - s, s * 2, s);   // landed rubble
      } else {
        c.fillStyle = '#4A4038'; c.fillRect(Math.round(x) - s, Math.round(y) - s, s * 2, s * 2);
        c.fillStyle = '#6E6152'; c.fillRect(Math.round(x) - s, Math.round(y) - s, s * 2 - 1, 1);
      }
    }
    // Dust haze
    c.fillStyle = `rgba(110,100,88,${Math.min(0.28, t / 9000).toFixed(2)})`;
    c.fillRect(0, 0, CW, CH);
    c.restore();
    // The tunnel behind folds shut: darkness sweeps in from the left
    const cover = Math.max(0, Math.min(1, (t - 2600) / 2200));
    if (cover > 0) {
      c.fillStyle = '#05060A';
      c.fillRect(0, 0, Math.round(CW * 0.42 * cover), CH);
      c.fillRect(Math.round(CW - CW * 0.42 * cover), 0, CW, CH);
    }
    // Impact flash
    if (t < 220) { c.fillStyle = `rgba(255,240,210,${(0.5 * (1 - t / 220)).toFixed(2)})`; c.fillRect(0, 0, CW, CH); }
  }

  // ── Memory flashes ──────────────────────────────────────
  /** Lena: 9x18 sprite (drawn at 2x by callers) — auburn hair, green dress */
  _drawLena(c, x, y, { faceless = false, arm = 0 } = {}) {
    const f = (col, px, py, w = 1, hh = 1) => { c.fillStyle = col; c.fillRect(x + px, y + py, w, hh); };
    f('#6B2E1E', 2, 0, 5, 2); f('#6B2E1E', 1, 2, 2, 7); f('#6B2E1E', 6, 2, 2, 7);   // long hair
    f(faceless ? '#2A2024' : '#E2B48C', 3, 2, 3, 4);                                    // face
    if (!faceless) { f('#2A1A14', 3, 3, 1, 1); f('#2A1A14', 5, 3, 1, 1); f('#B5605A', 4, 5, 1, 1); }
    f('#1F7A4C', 2, 6, 5, 6); f('#16603B', 1, 12, 7, 5); f('#2A9A60', 3, 7, 3, 1);       // dress
    f('#E2B48C', arm ? 7 : 0, arm ? 5 : 8, 1, 3);                                        // arm
    f('#3A2A20', 2, 17, 2, 1); f('#3A2A20', 5, 17, 2, 1);
  }

  _drawMemory(c, t, data) {
    const v = data.variant;
    const glitch = data.glitch || 0;
    // Dreamy warm base
    const bg = c.createLinearGradient(0, 0, 0, CH);
    bg.addColorStop(0, '#3A2A22'); bg.addColorStop(1, '#1A120E');
    c.fillStyle = bg; c.fillRect(0, 0, CW, CH);
    const faceless = glitch > 0.3 && (Math.floor(t / 900) % 3 === 0);

    if (v === 'kitchen') {
      c.fillStyle = '#F5D79A'; c.fillRect(200, 30, 60, 50);                  // sunny window
      c.fillStyle = '#7A5638'; c.fillRect(228, 30, 3, 50); c.fillRect(200, 54, 60, 3);
      c.fillStyle = 'rgba(255,225,150,0.12)';
      for (let i = 0; i < 30; i++) c.fillRect(200 - i * 2, 80 + i * 2, 60 + i, 2);   // light beam
      c.fillStyle = '#5A3C26'; c.fillRect(70, 118, 120, 8); c.fillRect(80, 126, 6, 30); c.fillRect(172, 126, 6, 30);
      c.fillStyle = '#C98A44'; c.fillRect(120, 108, 26, 10); c.fillStyle = '#E0A85A'; c.fillRect(122, 107, 22, 3);
      for (let i = 0; i < 3; i++) {                                           // steam
        const k = ((t / 1600) + i / 3) % 1;
        c.fillStyle = `rgba(255,240,220,${(0.4 * (1 - k)).toFixed(2)})`;
        c.fillRect(Math.round(128 + i * 5 + Math.sin(k * 6) * 3), Math.round(104 - k * 30), 2, 3);
      }
      c.save(); c.translate(150, 78); c.scale(2, 2);
      this._drawLena(c, 0, 0, { faceless, arm: Math.floor(t / 500) % 2 });
      c.restore();
      c.fillStyle = '#FFFFFF'; c.fillRect(157, 87, 2, 1);                     // flour on her nose
    } else if (v === 'wedding') {
      c.fillStyle = '#2A2A40'; c.fillRect(0, 0, CW, 120);
      c.fillStyle = '#20361E'; c.fillRect(0, 140, CW, 40);
      c.fillStyle = '#3A2A1C'; c.fillRect(150, 50, 14, 92);                    // ash tree
      c.fillStyle = '#2E4A2A';
      for (let i = 0; i < 40; i++) { const a = i * 2.4; c.fillRect(Math.round(157 + Math.cos(a) * (20 + i)), Math.round(42 + Math.sin(a) * (10 + i * 0.4)), 10, 6); }
      for (let i = 0; i < 24; i++) {                                           // petals
        const k = ((t / 5000) + i / 24) % 1;
        c.fillStyle = 'rgba(255,200,210,0.8)';
        c.fillRect(Math.round((i * 37 + Math.sin(k * 8 + i) * 12) % CW), Math.round(k * 150), 2, 1);
      }
      c.save(); c.translate(120, 104); c.scale(2, 2); this._drawLena(c, 0, 0, { faceless }); c.restore();
      c.fillStyle = '#FFFFFF'; c.fillRect(124, 104, 10, 3);                    // veil
      c.save(); c.translate(146, 102); c.scale(2, 2); this._drawElias(c, 0, 0, 0); c.restore();
    } else if (v === 'window') {
      c.fillStyle = '#0E1630'; c.fillRect(60, 30, 70, 80);                     // night window
      c.fillStyle = '#E8EDF5'; c.beginPath(); c.arc(100, 55, 8, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#5A3C26'; c.fillRect(93, 30, 3, 80); c.fillRect(60, 68, 70, 3);
      c.fillStyle = '#4A3020'; c.fillRect(140, 120, 40, 10); c.fillRect(140, 100, 6, 30);   // chair
      c.save(); c.translate(144, 86); c.scale(2, 2); this._drawLena(c, 0, 0, { faceless }); c.restore();
      c.fillStyle = '#D8CBA8'; c.fillRect(150, 106, 10, 6);                     // book
      for (let i = 0; i < 4; i++) {                                             // fading notes
        const k = ((t / 2400) + i / 4) % 1;
        c.fillStyle = `rgba(245,200,66,${(0.7 * (1 - k)).toFixed(2)})`;
        const nx = Math.round(170 + k * 50 + i * 6), ny = Math.round(90 - k * 50);
        c.fillRect(nx, ny, 2, 2); c.fillRect(nx + 1, ny - 5, 1, 5);
      }
    } else {
      // 'name': her silhouette dissolving into the dark
      c.fillStyle = '#0A0708'; c.fillRect(0, 0, CW, CH);
      const fade = 0.5 + 0.5 * Math.sin(t / 400);
      c.globalAlpha = 0.25 + 0.5 * fade;
      c.save(); c.translate(151, 100); c.scale(2, 2); this._drawLena(c, 0, 0, { faceless: true }); c.restore();
      c.globalAlpha = 1;
      this._drawLanternGlow(c, 160, 130, 60, 0.3);
    }

    // Dream vignette
    const g = c.createRadialGradient(CW / 2, CH / 2, 50, CW / 2, CH / 2, 200);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(8,4,4,0.85)');
    c.fillStyle = g; c.fillRect(0, 0, CW, CH);
    c.fillStyle = 'rgba(255,190,120,0.06)'; c.fillRect(0, 0, CW, CH);

    // Corruption: slices of the memory tear sideways, colour bleeds, static
    if (glitch > 0) {
      const tear = Math.random() < glitch * 0.6;
      if (tear) {
        const n = 1 + Math.floor(glitch * 5);
        for (let i = 0; i < n; i++) {
          const y = Math.floor(Math.random() * CH), hh = 2 + Math.floor(Math.random() * 10);
          const dx = Math.round((Math.random() - 0.5) * 40 * glitch);
          c.drawImage(this.canvas, 0, y, CW, hh, dx, y, CW, hh);
        }
      }
      c.fillStyle = `rgba(54,217,245,${(0.05 * glitch).toFixed(3)})`;
      c.fillRect(Math.round(Math.sin(t / 130) * 3 * glitch), 0, CW, CH);
      const dots = Math.floor(glitch * 120);
      for (let i = 0; i < dots; i++) {
        c.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.25)';
        c.fillRect(Math.floor(Math.random() * CW), Math.floor(Math.random() * CH), 2, 1);
      }
      // Moments where the memory blacks out entirely
      if (glitch > 0.5 && (t % 3100) < 90) { c.fillStyle = '#000'; c.fillRect(0, 0, CW, CH); }
    }
  }

  _makeCaveOutline() {
    const r = rng(2024);
    const pts = [];
    for (let i = 0; i < 260; i++) {
      const a = (i / 260) * Math.PI * 2;
      const rad = 70 + Math.sin(a * 3) * 22 + Math.sin(a * 7 + 1) * 10 + r() * 6;
      pts.push({ x: 160 + Math.cos(a) * rad * 1.5, y: 92 + Math.sin(a) * rad * 0.75 });
    }
    // A passage leading down-right
    for (let i = 0; i < 40; i++) {
      pts.push({ x: 230 + i * 2.2, y: 120 + i * 1.2 + r() * 2 });
      pts.push({ x: 222 + i * 2.2, y: 136 + i * 1.2 + r() * 2 });
    }
    return pts;
  }

  _drawDark(c, t) {
    const period = 2600;
    const k = (t % period) / period;
    const ring = k * 240;
    const n = Math.floor(t / period);
    this._sfx('ping' + n, n * period, t, () => this.game.audio?.playPulse?.('normal', 0.4));
    // Wall points light up as the ring passes, then fade
    for (const p of this._cave) {
      const d = Math.hypot(p.x - 160, (p.y - 100) * 1.6);
      const passed = ring - d;
      if (passed < 0) continue;
      const a = Math.max(0, 1 - passed / 90);
      if (a <= 0) continue;
      c.fillStyle = `rgba(54,217,245,${(a * 0.9).toFixed(2)})`;
      c.fillRect(Math.round(p.x), Math.round(p.y), 2, 1);
    }
    // The ring itself
    c.strokeStyle = `rgba(54,217,245,${(0.6 * (1 - k)).toFixed(2)})`;
    c.lineWidth = 1;
    c.beginPath();
    c.ellipse(160, 100, ring, ring / 1.6, 0, 0, Math.PI * 2);
    c.stroke();
    // Tiny Elias, lantern nearly dry
    this._drawElias(c, 157, 92, 0);
    c.fillStyle = '#B8862B'; c.fillRect(163, 99, 2, 2);
    this._drawLanternGlow(c, 164, 100, 14 + Math.sin(t / 60) * 2, 0.35);
  }
}
