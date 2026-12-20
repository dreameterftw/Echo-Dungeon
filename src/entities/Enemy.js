// ============================================================
// ECHO DUNGEON — Enemy base class
// FSM: idle → investigating → hunting → alert → returning
// ============================================================
import { CONFIG } from '../config.js';

export const ENEMY_STATE = {
  IDLE:          'idle',
  WANDER:        'wander',
  INVESTIGATING: 'investigating',
  HUNTING:       'hunting',
  ALERT:         'alert',
  RETURNING:     'returning',
};

export class Enemy {
  constructor(x, y, type, speed) {
    this.x     = x;
    this.y     = y;
    this.type  = type;
    this.speed = speed;
    this.alive = true;

    this.state           = ENEMY_STATE.IDLE;
    this._targetX        = x;
    this._targetY        = y;
    this._homeX          = x;
    this._homeY          = y;
    this._stateTimer     = 0;
    this._wanderTimer    = 0;
    this._wanderInterval = 2000 + Math.random() * 3000;

    // Detection
    this.detectedPlayer  = false;
    this.lastKnownX      = x;
    this.lastKnownY      = y;

    // Reveal by sonar
    this.revealedUntil   = 0;

    // Alert indicator (for Screamer)
    this.alertPulse      = 0;

    // Animation
    this._animTime = 0;
    this._frame    = 0;

    // Damage cooldown
    this._damageCd = 0;

    // State label for HUD
    this.stateLabel = '';

    // Half-extents
    this.hw = 5;
    this.hh = 5;
  }

  // ── Shared update logic ──────────────────────────────────

  update(dt, game) {
    if (!this.alive) return;

    this._animTime += dt;
    this._stateTimer += dt;
    if (this._damageCd > 0) this._damageCd -= dt;

    this._updateState(dt, game);
  }

  _updateState(dt, game) {
    // Override in subclass
  }

  // ── Movement ─────────────────────────────────────────────

  _moveToward(tx, ty, speed, dt, collision) {
    const dx   = tx - this.x;
    const dy   = ty - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 2) return true;  // arrived

    const nx = dx / dist;
    const ny = dy / dist;

    const result = collision.move(
      this.x, this.y,
      nx * speed * dt * 0.001,
      ny * speed * dt * 0.001,
      this.hw, this.hh,
      new Set()
    );
    this.x = result.x;
    this.y = result.y;
    return false;
  }

  _pickWanderTarget(collision) {
    // Pick a random direction and try to move there
    const angle = Math.random() * Math.PI * 2;
    const dist  = 30 + Math.random() * 60;
    this._targetX = this.x + Math.cos(angle) * dist;
    this._targetY = this.y + Math.sin(angle) * dist;
  }

  // ── Interaction ──────────────────────────────────────────

  investigate(x, y) {
    if (this.state === ENEMY_STATE.HUNTING) return;
    this.lastKnownX = x;
    this.lastKnownY = y;
    this.state       = ENEMY_STATE.INVESTIGATING;
    this._stateTimer = 0;
    this._targetX    = x;
    this._targetY    = y;
  }

  canDamage() {
    return this._damageCd <= 0;
  }

  applyDamageCd(ms = 1000) {
    this._damageCd = ms;
  }

  get isRevealed() { return Date.now() < this.revealedUntil; }

  // ── Render ───────────────────────────────────────────────

  render(ctx, timeMs) {
    if (!this.alive) return;
    if (!this.isRevealed && timeMs > this.revealedUntil) return;

    const x = Math.round(this.x);
    const y = Math.round(this.y);

    this._drawBody(ctx, x, y, timeMs);
    this._drawStateIndicator(ctx, x, y, timeMs);
  }

  _drawBody(ctx, x, y, timeMs) {
    // Override in subclass
    ctx.fillStyle = '#E34B55';
    ctx.fillRect(x - 4, y - 4, 8, 8);
  }

  _drawStateIndicator(ctx, x, y, timeMs) {
    if (!this.isRevealed) return;

    const stateColors = {
      [ENEMY_STATE.IDLE]:          'rgba(100,180,100,0.8)',
      [ENEMY_STATE.WANDER]:        'rgba(100,180,100,0.6)',
      [ENEMY_STATE.INVESTIGATING]: 'rgba(245,200,66,0.9)',
      [ENEMY_STATE.HUNTING]:       'rgba(227,75,85,1.0)',
      [ENEMY_STATE.ALERT]:         'rgba(227,75,85,1.0)',
      [ENEMY_STATE.RETURNING]:     'rgba(100,100,200,0.7)',
    };

    const color = stateColors[this.state] || 'white';

    // State dot
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y - 12, 2, 0, Math.PI * 2);
    ctx.fill();

    // "!" or "?" marker
    if (this.state === ENEMY_STATE.HUNTING || this.state === ENEMY_STATE.ALERT) {
      ctx.font      = '8px Courier New';
      ctx.fillStyle = '#E34B55';
      ctx.textAlign = 'center';
      ctx.fillText('!', x, y - 14);
      ctx.textAlign = 'left';
    } else if (this.state === ENEMY_STATE.INVESTIGATING) {
      ctx.font      = '8px Courier New';
      ctx.fillStyle = '#F5C842';
      ctx.textAlign = 'center';
      ctx.fillText('?', x, y - 14);
      ctx.textAlign = 'left';
    }
  }

  _drawShadow(ctx, x, y) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 7, 5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
