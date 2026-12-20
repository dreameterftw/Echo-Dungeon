// ============================================================
// ECHO DUNGEON — Enemy base class
// FSM: idle → wander → investigating → hunting → returning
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

    this.detectedPlayer  = false;
    this.lastKnownX      = x;
    this.lastKnownY      = y;

    // Reveal (game-time ms)
    this.revealedUntil   = 0;
    this.revealedAt      = 0;
    this._now            = 0;

    this.alertPulse      = 0;
    this._animTime = 0;
    this._frame    = 0;
    this._damageCd = 0;
    this.stateLabel = '';

    this.hw = 5;
    this.hh = 5;

    // Pathing
    this._path      = null;
    this._pathGoal  = -1;
    this._pathAge   = 0;
    this._stuckTime = 0;
    this._lastX = x; this._lastY = y;
  }

  // ── Shared update logic ──────────────────────────────────

  update(dt, game) {
    if (!this.alive) return;
    this._now = game.timeMs || 0;
    this._animTime += dt;
    this._stateTimer += dt;
    if (this._damageCd > 0) this._damageCd -= dt;
    this._updateState(dt, game);
  }

  _updateState(dt, game) {
    // Override in subclass
  }

  // ── Movement ─────────────────────────────────────────────

  /**
   * Move toward a world target using straight lines when there is line of
   * sight, otherwise a cached BFS path. Returns true when arrived OR when the
   * target is unreachable (so state machines can move on).
   */
  _moveToward(tx, ty, speed, dt, collision) {
    const dx = tx - this.x, dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 3) { this._path = null; this._stuckTime = 0; return true; }

    let gx = tx, gy = ty;
    if (!collision.hasLOS(this.x, this.y, tx, ty)) {
      const TS = CONFIG.TILE_SIZE;
      const goalKey = Math.floor(ty / TS) * 4096 + Math.floor(tx / TS);
      this._pathAge += dt;
      if (!this._path || this._pathGoal !== goalKey || this._pathAge > 900) {
        this._path = collision.findPath(this.x, this.y, tx, ty);
        this._pathGoal = goalKey;
        this._pathAge = 0;
      }
      if (!this._path) return true;                 // unreachable
      while (this._path.length && Math.hypot(this._path[0].x - this.x, this._path[0].y - this.y) < 4) {
        this._path.shift();
      }
      if (!this._path.length) { this._path = null; return true; }
      gx = this._path[0].x; gy = this._path[0].y;
    } else {
      this._path = null;
    }

    const ndx = gx - this.x, ndy = gy - this.y;
    const nd  = Math.hypot(ndx, ndy) || 1;
    const step = speed * dt * 0.001;
    const r = collision.move(this.x, this.y, (ndx / nd) * step, (ndy / nd) * step, this.hw, this.hh);
    this.x = r.x; this.y = r.y;

    // Stuck detection: if we barely moved for a while, give up on this target
    const moved = Math.hypot(this.x - this._lastX, this.y - this._lastY);
    this._lastX = this.x; this._lastY = this.y;
    if (moved < step * 0.2) {
      this._stuckTime += dt;
      if (this._stuckTime > 700) { this._stuckTime = 0; this._path = null; return true; }
    } else {
      this._stuckTime = 0;
    }
    return false;
  }

  _pickWanderTarget() {
    const angle = Math.random() * Math.PI * 2;
    const dist  = 30 + Math.random() * 60;
    this._targetX = this._homeX + Math.cos(angle) * dist;
    this._targetY = this._homeY + Math.sin(angle) * dist;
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

  canDamage() { return this._damageCd <= 0; }
  applyDamageCd(ms = 1000) { this._damageCd = ms; }

  get isRevealed() { return this._now < this.revealedUntil; }

  /** Is this enemy actively threatening the player? */
  get isThreat() {
    return this.state === ENEMY_STATE.HUNTING || this.state === ENEMY_STATE.INVESTIGATING ||
           this.state === ENEMY_STATE.ALERT;
  }

  // ── Render ───────────────────────────────────────────────

  render(ctx, timeMs) {
    if (!this.alive) return;
    if (timeMs >= this.revealedUntil) return;

    const remaining = this.revealedUntil - timeMs;
    const fade = Math.min(1, remaining / 700);
    const x = Math.round(this.x);
    const y = Math.round(this.y);

    ctx.globalAlpha = fade;
    this._drawBody(ctx, x, y, timeMs);
    this._drawStateIndicator(ctx, x, y, timeMs);
    ctx.globalAlpha = 1;
  }

  _drawBody(ctx, x, y) {
    ctx.fillStyle = '#E34B55';
    ctx.fillRect(x - 4, y - 4, 8, 8);
  }

  _drawStateIndicator(ctx, x, y) {
    const t = this._animTime;
    if (this.state === ENEMY_STATE.HUNTING || this.state === ENEMY_STATE.ALERT) {
      const bob = Math.round(Math.sin(t / 90));
      ctx.fillStyle = '#E34B55';
      ctx.fillRect(x - 1, y - 19 + bob, 2, 5);
      ctx.fillRect(x - 1, y - 13 + bob, 2, 2);
    } else if (this.state === ENEMY_STATE.INVESTIGATING) {
      ctx.fillStyle = '#F5C842';
      // pixel "?"
      ctx.fillRect(x - 2, y - 19, 4, 1);
      ctx.fillRect(x + 1, y - 18, 1, 2);
      ctx.fillRect(x, y - 16, 1, 1);
      ctx.fillRect(x - 1, y - 15, 1, 1);
      ctx.fillRect(x - 1, y - 13, 1, 1);
    } else if (this.state === ENEMY_STATE.RETURNING) {
      ctx.fillStyle = 'rgba(122,143,166,0.8)';
      ctx.fillRect(x - 2, y - 15, 1, 1); ctx.fillRect(x, y - 15, 1, 1); ctx.fillRect(x + 2, y - 15, 1, 1);
    } else {
      ctx.fillStyle = 'rgba(100,180,120,0.7)';
      ctx.fillRect(x - 1, y - 15, 2, 2);
    }
  }

  _drawShadow(ctx, x, y) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 7, 6, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
