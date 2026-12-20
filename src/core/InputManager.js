// ============================================================
// ECHO DUNGEON — InputManager
// Keyboard + Mouse + Touch (virtual joystick)
// Actions are one-shot: triggered on press, cleared at endFrame().
// ============================================================

const KEY_ACTIONS = {
  ' ':      'pulseNormal',
  'f':      'pulseNormal',
  'q':      'pulseWhisper',
  'r':      'pulseScream',
  'g':      'throwStone',
  'e':      'interact',
  'c':      'ability',
  'escape': 'pause',
  'p':      'pause',
  'm':      'mute',
  // Demo shortcuts (ignored unless demo mode is enabled)
  'j':      'demoRun',
  'b':      'demoBoss',
  'x':      'demoComedy',
};

export class InputManager {
  constructor(canvas) {
    this._canvas = canvas;

    this.keys     = {};
    this.mouse    = { x: 0, y: 0, down: false, lastMove: 0, onCanvas: false };
    this.joystick = { x: 0, y: 0, active: false };
    this.usingTouch = false;

    this._actions = new Set();

    this._joystickTouchId = null;
    this._joystickOrigin  = { x: 0, y: 0 };
    this._joystickMaxDist = 50;

    this._bindKeyboard();
    this._bindMouse();
    this._bindTouchJoystick();
    this._bindMobileButtons();
  }

  // ── Public API ──────────────────────────────────────────

  isDown(key) {
    return !!this.keys[key.toLowerCase()];
  }

  /** Was an action triggered since the last endFrame()? */
  wasPressed(action) {
    return this._actions.has(action);
  }

  /** Call once per frame after all systems have read input */
  endFrame() {
    this._actions.clear();
  }

  triggerAction(action) {
    this._actions.add(action);
  }

  clearAction(action) {
    this._actions.delete(action);
  }

  /** Release everything (used when pausing / losing focus) */
  reset() {
    this.keys = {};
    this._actions.clear();
    this.joystick.x = 0; this.joystick.y = 0; this.joystick.active = false;
    this._joystickTouchId = null;
    const thumb = document.getElementById('joystickThumb');
    if (thumb) thumb.style.transform = 'translate(0px, 0px)';
  }

  /** Movement direction from WASD/Arrows or joystick (length <= 1) */
  getMovement() {
    let dx = 0, dy = 0;
    if (this.joystick.active) {
      dx = this.joystick.x;
      dy = this.joystick.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.18) return { dx: 0, dy: 0 };   // dead zone
    } else {
      if (this.keys['arrowleft']  || this.keys['a']) dx -= 1;
      if (this.keys['arrowright'] || this.keys['d']) dx += 1;
      if (this.keys['arrowup']    || this.keys['w']) dy -= 1;
      if (this.keys['arrowdown']  || this.keys['s']) dy += 1;
      if (dx !== 0 && dy !== 0) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
    }
    return { dx, dy };
  }

  /** True if the mouse has been used for aiming recently */
  get mouseAimActive() {
    return !this.usingTouch && this.mouse.onCanvas && performance.now() - this.mouse.lastMove < 4000;
  }

  // ── Private ─────────────────────────────────────────────

  _bindKeyboard() {
    this._onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      // Let form controls (settings sliders) keep their keys
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      this.keys[k] = true;
      this.usingTouch = false;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (e.repeat) return;
      const action = KEY_ACTIONS[k];
      if (action) this.triggerAction(action);
    };
    this._onKeyUp = (e) => {
      this.keys[e.key.toLowerCase()] = false;
    };
    this._onBlur = () => this.reset();

    document.addEventListener('keydown', this._onKeyDown);
    document.addEventListener('keyup',   this._onKeyUp);
    window.addEventListener('blur',      this._onBlur);
  }

  _bindMouse() {
    const toCanvas = (e) => {
      const rect = this._canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) * (this._canvas.width  / rect.width),
        y: (e.clientY - rect.top)  * (this._canvas.height / rect.height),
      };
    };
    this._onMouseMove = (e) => {
      const p = toCanvas(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
      this.mouse.lastMove = performance.now();
      this.mouse.onCanvas = true;
    };
    this._onMouseDown = (e) => {
      if (this.usingTouch) return;
      this.mouse.down = true;
      this._onMouseMove(e);
      if (e.button === 0) this.triggerAction('throwStone');
      if (e.button === 2) this.triggerAction('pulseNormal');
    };
    this._onMouseUp    = () => { this.mouse.down = false; };
    this._onMouseLeave = () => { this.mouse.onCanvas = false; };

    this._canvas.addEventListener('mousemove',   this._onMouseMove);
    this._canvas.addEventListener('mousedown',   this._onMouseDown);
    this._canvas.addEventListener('mouseleave',  this._onMouseLeave);
    window.addEventListener('mouseup',           this._onMouseUp);
    this._canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _bindTouchJoystick() {
    const zone = document.getElementById('joystickZone');
    if (!zone) return;
    const thumb = document.getElementById('joystickThumb');
    const maxD  = this._joystickMaxDist;

    zone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.usingTouch = true;
      if (this._joystickTouchId !== null) return;
      const t = e.changedTouches[0];
      this._joystickTouchId = t.identifier;
      const r = zone.getBoundingClientRect();
      this._joystickOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      this.joystick.active = true;
      this._updateJoystick(t, thumb, maxD);
    }, { passive: false });

    zone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this._joystickTouchId) this._updateJoystick(t, thumb, maxD);
      }
    }, { passive: false });

    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== this._joystickTouchId) continue;
        this._joystickTouchId = null;
        this.joystick.x = 0; this.joystick.y = 0; this.joystick.active = false;
        if (thumb) thumb.style.transform = 'translate(0px, 0px)';
      }
    };
    zone.addEventListener('touchend',    end, { passive: false });
    zone.addEventListener('touchcancel', end, { passive: false });
  }

  _updateJoystick(t, thumb, maxD) {
    const dx = t.clientX - this._joystickOrigin.x;
    const dy = t.clientY - this._joystickOrigin.y;
    const dist = Math.min(Math.hypot(dx, dy), maxD);
    const ang  = Math.atan2(dy, dx);
    const nx = Math.cos(ang) * dist, ny = Math.sin(ang) * dist;
    this.joystick.x = nx / maxD;
    this.joystick.y = ny / maxD;
    if (thumb) thumb.style.transform = `translate(${nx}px, ${ny}px)`;
  }

  _bindMobileButtons() {
    const map = {
      btnPulseWhisper: 'pulseWhisper',
      btnPulseNormal:  'pulseNormal',
      btnPulseScream:  'pulseScream',
      btnThrowStone:   'throwStone',
      btnInteract:     'interact',
      btnAbility:      'ability',
      btnPause:        'pause',
    };
    for (const [id, action] of Object.entries(map)) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.usingTouch = true;
        this.triggerAction(action);
      }, { passive: false });
      el.addEventListener('click', (e) => {
        // Mouse clicks on desktop (touch already handled above)
        if (!this.usingTouch) this.triggerAction(action);
        e.preventDefault();
      });
    }
  }
}
