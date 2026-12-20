// ============================================================
// ECHO DUNGEON — InputManager
// Keyboard + Mouse + Touch (virtual joystick)
// ============================================================

export class InputManager {
  constructor(canvas) {
    this._canvas = canvas;

    // --- Keyboard state ---
    this.keys = {};

    // --- Mouse ---
    this.mouse = { x: 0, y: 0, down: false };

    // --- Virtual joystick ---
    this.joystick = { x: 0, y: 0, active: false };

    // --- Action queue (single-frame actions) ---
    this._actions = new Set();
    this._prevActions = new Set();

    // --- Touch ids ---
    this._joystickTouchId  = null;
    this._joystickOrigin   = { x: 0, y: 0 };
    this._joystickMaxDist  = 50;

    this._bindKeyboard();
    this._bindMouse();
    this._bindTouchJoystick();
    this._bindMobileButtons();
  }

  // ── Public API ──────────────────────────────────────────

  /** Is a key/action currently held? */
  isDown(key) {
    return !!this.keys[key.toLowerCase()];
  }

  /** Was an action triggered this frame (edge detect)? */
  wasPressed(action) {
    return this._actions.has(action) && !this._prevActions.has(action);
  }

  /** Call once per frame AFTER all systems have read input */
  endFrame() {
    this._prevActions = new Set(this._actions);
  }

  /** Trigger an action programmatically (mobile buttons) */
  triggerAction(action) {
    this._actions.add(action);
  }

  /** Clear an action */
  clearAction(action) {
    this._actions.delete(action);
  }

  /** Movement direction from WASD/Arrows or joystick */
  getMovement() {
    let dx = 0;
    let dy = 0;

    if (this.joystick.active) {
      dx = this.joystick.x;
      dy = this.joystick.y;
    } else {
      if (this.keys['arrowleft']  || this.keys['a']) dx -= 1;
      if (this.keys['arrowright'] || this.keys['d']) dx += 1;
      if (this.keys['arrowup']    || this.keys['w']) dy -= 1;
      if (this.keys['arrowdown']  || this.keys['s']) dy += 1;

      // Normalize diagonal
      if (dx !== 0 && dy !== 0) {
        const len = Math.sqrt(dx * dx + dy * dy);
        dx /= len;
        dy /= len;
      }
    }

    return { dx, dy };
  }

  destroy() {
    document.removeEventListener('keydown', this._onKeyDown);
    document.removeEventListener('keyup',   this._onKeyUp);
    this._canvas.removeEventListener('mousemove', this._onMouseMove);
    this._canvas.removeEventListener('mousedown', this._onMouseDown);
    this._canvas.removeEventListener('mouseup',   this._onMouseUp);
  }

  // ── Private ─────────────────────────────────────────────

  _bindKeyboard() {
    this._onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = true;

      // Prevent page scroll with arrow/space
      if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) {
        e.preventDefault();
      }

      // Map keyboard to actions
      switch (k) {
        case 'q':           this.triggerAction('pulseWhisper'); break;
        case 'e':           this.triggerAction('interact');     break;
        case 'f':           this.triggerAction('pulseNormal');  break;
        case 'r':           this.triggerAction('pulseScream');  break;
        case 'g':           this.triggerAction('throwStone');   break;
        case ' ':           this.triggerAction('pulseNormal');  break;
        case 'escape':      this.triggerAction('pause');        break;
        case 'p':           this.triggerAction('pause');        break;

        // Demo shortcuts
        case 'j':           this.triggerAction('demoRun');      break;
        case 'b':           this.triggerAction('demoBoss');     break;
        case 'x':           this.triggerAction('demoComedy');   break;
      }
    };

    this._onKeyUp = (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = false;

      // Clear held actions on release
      switch (k) {
        case 'q': this.clearAction('pulseWhisper'); break;
        case 'f': this.clearAction('pulseNormal');  break;
        case 'r': this.clearAction('pulseScream');  break;
      }
    };

    document.addEventListener('keydown', this._onKeyDown);
    document.addEventListener('keyup',   this._onKeyUp);
  }

  _bindMouse() {
    const toCanvas = (e) => {
      const rect = this._canvas.getBoundingClientRect();
      const scaleX = this._canvas.width  / rect.width;
      const scaleY = this._canvas.height / rect.height;
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top)  * scaleY,
      };
    };

    this._onMouseMove = (e) => {
      const p = toCanvas(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
    };

    this._onMouseDown = (e) => {
      this.mouse.down = true;
      if (e.button === 0) this.triggerAction('pulseNormal');
      if (e.button === 2) this.triggerAction('pulseWhisper');
    };

    this._onMouseUp = (e) => {
      this.mouse.down = false;
    };

    this._canvas.addEventListener('mousemove',    this._onMouseMove);
    this._canvas.addEventListener('mousedown',    this._onMouseDown);
    this._canvas.addEventListener('mouseup',      this._onMouseUp);
    this._canvas.addEventListener('contextmenu',  (e) => e.preventDefault());
  }

  _bindTouchJoystick() {
    const joystickZone = document.getElementById('joystickZone');
    if (!joystickZone) return;

    const thumb = document.getElementById('joystickThumb');
    const maxD  = this._joystickMaxDist;

    joystickZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this._joystickTouchId !== null) return;
      const t = e.changedTouches[0];
      this._joystickTouchId = t.identifier;
      const r = joystickZone.getBoundingClientRect();
      this._joystickOrigin = {
        x: r.left + r.width  / 2,
        y: r.top  + r.height / 2,
      };
      this.joystick.active = true;
    }, { passive: false });

    joystickZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier !== this._joystickTouchId) continue;
        const dx = t.clientX - this._joystickOrigin.x;
        const dy = t.clientY - this._joystickOrigin.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const clampedDist = Math.min(dist, maxD);
        const angle = Math.atan2(dy, dx);
        const nx = Math.cos(angle) * clampedDist;
        const ny = Math.sin(angle) * clampedDist;

        this.joystick.x = nx / maxD;
        this.joystick.y = ny / maxD;

        if (thumb) {
          thumb.style.transform = `translate(${nx}px, ${ny}px)`;
        }
      }
    }, { passive: false });

    const endJoystick = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== this._joystickTouchId) continue;
        this._joystickTouchId = null;
        this.joystick = { x: 0, y: 0, active: false };
        if (thumb) thumb.style.transform = 'translate(0, 0)';
      }
    };

    joystickZone.addEventListener('touchend',    endJoystick, { passive: false });
    joystickZone.addEventListener('touchcancel', endJoystick, { passive: false });
  }

  _bindMobileButtons() {
    const map = {
      btnPulseWhisper: 'pulseWhisper',
      btnPulseNormal:  'pulseNormal',
      btnPulseScream:  'pulseScream',
      btnThrowStone:   'throwStone',
      btnInteract:     'interact',
      btnPause:        'pause',
    };

    for (const [id, action] of Object.entries(map)) {
      const el = document.getElementById(id);
      if (!el) continue;

      el.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.triggerAction(action);
      }, { passive: false });

      el.addEventListener('touchend', (e) => {
        e.preventDefault();
        this.clearAction(action);
      }, { passive: false });

      // Also work with mouse for testing on desktop
      el.addEventListener('mousedown', () => this.triggerAction(action));
      el.addEventListener('mouseup',   () => this.clearAction(action));
    }
  }
}
