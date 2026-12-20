// ============================================================
// ECHO DUNGEON — In-game HUD (DOM overlay)
// Only writes to the DOM when a value actually changes.
// ============================================================
import { h, formatTime } from './dom.js';

export class HUD {
  constructor(root, game) {
    this.game = game;
    this._cache = {};

    this._floor   = h('div', { class: 'hud-floor' });
    this._hearts  = h('div', { class: 'hud-hearts', 'aria-label': 'Health' });
    this._objective = h('div', { class: 'hud-objective' });
    this._noiseFill = h('div', { class: 'hud-noise-fill' });
    this._stones  = h('div', { class: 'hud-stat', title: 'Stones' });
    this._key     = h('div', { class: 'hud-stat hud-key hidden', title: 'Key' }, '⚷ KEY');
    this._gem     = h('div', { class: 'hud-stat hud-gem hidden', title: 'Gem (creatures hear you further)' });
    this._timer   = h('div', { class: 'hud-timer' });
    this._fps     = h('div', { class: 'hud-fps hidden' });
    this._prompt  = h('div', { class: 'hud-prompt hidden' });
    this._hint    = h('div', { class: 'hud-hint hidden' });
    this._message = h('div', { class: 'hud-message hidden' });
    this._toast   = h('div', { class: 'hud-toast hidden' });
    this._flash   = h('div', { class: 'hud-flash' });
    this._danger  = h('div', { class: 'hud-danger' });

    this._slots = {};
    const slot = (id, key, label) => {
      const fill = h('div', { class: 'slot-cd' });
      const el = h('div', { class: `hud-slot slot-${id}` },
        fill, h('span', { class: 'slot-key' }, key), h('span', { class: 'slot-label' }, label));
      this._slots[id] = { el, fill, last: -1 };
      return el;
    };

    const pauseBtn = h('button', { class: 'hud-pause', 'aria-label': 'Pause',
      onclick: () => game.pause() }, '❚❚');

    this.el = h('div', { id: 'hud', class: 'hidden' },
      this._flash, this._danger,
      h('div', { class: 'hud-top-left' }, this._floor, this._hearts, this._timer),
      h('div', { class: 'hud-top-center' }, this._objective),
      h('div', { class: 'hud-top-right' },
        h('div', { class: 'hud-noise', title: 'Noise' },
          h('span', { class: 'hud-noise-label' }, 'NOISE'),
          h('div', { class: 'hud-noise-bar' }, this._noiseFill)),
        this._stones, this._key, this._gem, pauseBtn),
      h('div', { class: 'hud-bottom' },
        this._prompt,
        h('div', { class: 'hud-slots' },
          slot('whisper', 'Q', 'Whisper'),
          slot('normal', 'F', 'Sonar'),
          slot('scream', 'R', 'Scream'),
          slot('stone', 'G', 'Stone'),
          slot('ability', 'C', 'Ability'))),
      this._hint, this._message, this._toast, this._fps,
    );
    root.appendChild(this.el);
  }

  show() { this.el.classList.remove('hidden'); }
  hide() { this.el.classList.add('hidden'); }

  _set(key, value, fn) {
    if (this._cache[key] === value) return;
    this._cache[key] = value;
    fn(value);
  }

  flashDamage() {
    this._flash.classList.remove('on');
    void this._flash.offsetWidth;   // restart animation
    this._flash.classList.add('on');
  }

  toast(text, ms = 2200) {
    this._toast.textContent = text;
    this._toast.classList.remove('hidden');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => this._toast.classList.add('hidden'), ms);
  }

  setHint(text) {
    this._set('hint', text || '', (v) => {
      this._hint.textContent = v;
      this._hint.classList.toggle('hidden', !v);
    });
  }

  update(game) {
    const p = game.player;
    if (!p) return;
    const fd = game.floors.floorData;

    this._set('floor', `${fd.subtitle} · ${fd.name}`, v => { this._floor.textContent = v; });
    this._set('hp', `${p.health}/${p.maxHealth}`, () => {
      this._hearts.textContent = '';
      for (let i = 0; i < p.maxHealth; i++) {
        this._hearts.appendChild(h('span', { class: i < p.health ? 'heart' : 'heart empty' }));
      }
    });
    this._set('obj', game.objectiveText, v => { this._objective.textContent = v; });

    const noise = Math.round(game.noiseSystem.currentLevel * 50) / 50;
    this._set('noise', noise, v => {
      this._noiseFill.style.transform = `scaleX(${v})`;
      this._noiseFill.classList.toggle('loud', v > 0.6);
    });
    this._set('stones', p.stonesRemaining, v => { this._stones.textContent = `● ${v}`; });
    const kp = game.keyParts;
    let keyText = '';
    if (p.hasKey) keyText = '⚷ KEY';
    else if (kp && kp.total > 1 && !game.doorOpened) keyText = '⚷ ' + '◆'.repeat(kp.found) + '◇'.repeat(kp.total - kp.found);
    this._set('key', keyText, v => {
      this._key.textContent = v;
      this._key.classList.toggle('hidden', !v);
    });
    this._set('gem', game.hasGem ? game.gemKind : '', v => {
      this._gem.textContent = v ? `◆ ${v.toUpperCase()}` : '';
      this._gem.className = `hud-stat hud-gem ${v ? 'gem-' + v : 'hidden'}`;
    });

    // Collapse timer
    const col = game.collapse;
    if (col) {
      const rem = col.remainingMs;
      const txt = col.collapsing ? 'COLLAPSING' : formatTime(Math.ceil(rem / 1000));
      const cls = col.collapsing ? 'collapse' : rem < 30000 ? 'crit' : rem < 60000 ? 'warn' : '';
      this._set('timer', txt + cls, () => {
        this._timer.textContent = col.collapsing ? '⚠ COLLAPSING — GET OUT' : `⧗ ${txt}`;
        this._timer.className = `hud-timer ${cls}`;
      });
    }

    // Cooldowns
    const s = game.sonarSystem;
    this._slot('whisper', s.getCooldownFraction('whisper'));
    this._slot('normal',  s.getCooldownFraction('normal'));
    this._slot('scream',  p.screamCharges > 0 ? s.getCooldownFraction('scream') : 1);
    this._set('screamLabel', p.screamCharges, v => {
      this._slots.scream.el.querySelector('.slot-label').textContent = `Scream ×${v}`;
    });
    this._slot('stone',   p.stonesRemaining > 0 ? 0 : 1);
    this._slot('ability', p.abilityCooldownFraction);
    this._set('abilityName', `${p.classData.abilityName} ×${p.abilityCharges}`, v => {
      this._slots.ability.el.querySelector('.slot-label').textContent = v;
    });

    // Interaction prompt
    this._set('prompt', game.promptText || '', v => {
      this._prompt.textContent = v;
      this._prompt.classList.toggle('hidden', !v);
    });

    // Story / transmission / wall messages
    const msg = game.story.activeMessage;
    const key = msg ? msg.text + msg.type : '';
    this._set('msg', key, () => {
      this._message.className = `hud-message ${msg ? 'msg-' + msg.type : 'hidden'}`;
      this._message.textContent = msg ? msg.text : '';
    });

    // Danger vignette (visual equivalent of the proximity heartbeat)
    const d = Math.round(game.dangerLevel * 20) / 20;
    this._set('danger', d, v => { this._danger.style.opacity = String(v); });

    // FPS
    const showFps = game.score.settings.showFps;
    this._set('fpsOn', showFps, v => this._fps.classList.toggle('hidden', !v));
    if (showFps) this._set('fps', game.loop.fps, v => { this._fps.textContent = `${v} FPS`; });
  }

  _slot(id, frac) {
    const s = this._slots[id];
    const v = Math.round(frac * 40) / 40;
    if (s.last === v) return;
    s.last = v;
    s.fill.style.transform = `scaleY(${v})`;
    s.el.classList.toggle('ready', v === 0);
  }
}
