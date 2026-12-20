// ============================================================
// ECHO DUNGEON — Stalker Enemy
// Patrols, vision cone, investigates
// ============================================================
import { Enemy, ENEMY_STATE } from './Enemy.js';
import { CONFIG } from '../config.js';

const VISION_RANGE = 90;
const VISION_ANGLE = Math.PI / 2.5;   // ~72 degree cone

export class Stalker extends Enemy {
  constructor(x, y) {
    super(x, y, 'stalker', CONFIG.STALKER_SPEED);

    this._patrolPoints  = this._genPatrol(x, y);
    this._patrolIdx     = 0;
    this._facing        = 0;   // angle in radians
    this._rotateTimer   = 0;

    this._hearRange     = CONFIG.ENEMY_HEAR_DIST.stalker;
    this._lostTimer     = 0;
  }

  _genPatrol(cx, cy) {
    const pts = [];
    const count = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = 30 + Math.random() * 50;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    return pts;
  }

  _updateState(dt, game) {
    const { player, noiseSystem, collision, audio } = game;

    // Check vision
    const canSeePlayer = this._checkVision(player, collision);

    switch (this.state) {
      case ENEMY_STATE.IDLE:
      case ENEMY_STATE.WANDER: {
        // Patrol
        const pt      = this._patrolPoints[this._patrolIdx];
        const arrived = this._moveToward(pt.x, pt.y, this.speed, dt, collision);
        if (arrived) {
          this._patrolIdx = (this._patrolIdx + 1) % this._patrolPoints.length;
          // Pause briefly
          this.state       = ENEMY_STATE.IDLE;
          this._stateTimer = 0;
        }

        // Update facing based on movement
        const dx = pt.x - this.x;
        const dy = pt.y - this.y;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
          this._facing = Math.atan2(dy, dx);
        }

        // Idle rotation
        this._rotateTimer += dt;
        if (this._rotateTimer > 2000 && this.state === ENEMY_STATE.IDLE) {
          this._rotateTimer = 0;
          this._facing += (Math.random() - 0.5) * 1.5;
          if (this._stateTimer > 1500) {
            this.state = ENEMY_STATE.WANDER;
          }
        }

        if (canSeePlayer) {
          this.state       = ENEMY_STATE.HUNTING;
          this._stateTimer = 0;
          if (audio) audio.playEnemyAlert('stalker');
        }

        const ev = noiseSystem.getMostIntenseNear(this.x, this.y, this._hearRange);
        if (ev && ev.intensity > 0.3) {
          this.investigate(ev.x, ev.y);
        }
        break;
      }

      case ENEMY_STATE.INVESTIGATING: {
        this._moveToward(this._targetX, this._targetY, this.speed * 1.2, dt, collision);
        const dx = this._targetX - this.x;
        const dy = this._targetY - this.y;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this._facing = Math.atan2(dy, dx);

        if (canSeePlayer) {
          this.state       = ENEMY_STATE.HUNTING;
          this._stateTimer = 0;
          if (audio) audio.playEnemyAlert('stalker');
        }

        if (this._stateTimer > 4000) {
          this.state       = ENEMY_STATE.RETURNING;
          this._stateTimer = 0;
        }
        break;
      }

      case ENEMY_STATE.HUNTING: {
        this._targetX = player.x;
        this._targetY = player.y;
        this._moveToward(this._targetX, this._targetY, this.speed * 1.5, dt, collision);

        const dx = player.x - this.x;
        const dy = player.y - this.y;
        this._facing = Math.atan2(dy, dx);

        // Damage
        if (dx * dx + dy * dy < 12 * 12 && this.canDamage()) {
          player.takeDamage(1);
          this.applyDamageCd(800);
          if (audio) audio.playDamage();
        }

        // Lost sight
        if (!canSeePlayer) {
          this._lostTimer += dt;
          if (this._lostTimer > 2000) {
            this._lostTimer  = 0;
            this.state       = ENEMY_STATE.INVESTIGATING;
            this._targetX    = player.x + (Math.random() - 0.5) * 30;
            this._targetY    = player.y + (Math.random() - 0.5) * 30;
            this._stateTimer = 0;
          }
        } else {
          this._lostTimer = 0;
        }
        break;
      }

      case ENEMY_STATE.RETURNING: {
        const pt = this._patrolPoints[this._patrolIdx];
        const arrived = this._moveToward(pt.x, pt.y, this.speed, dt, collision);
        if (arrived || this._stateTimer > 6000) {
          this.state       = ENEMY_STATE.WANDER;
          this._stateTimer = 0;
        }

        if (canSeePlayer) {
          this.state       = ENEMY_STATE.HUNTING;
          this._stateTimer = 0;
        }
        break;
      }
    }
  }

  _checkVision(player, collision) {
    const dx   = player.x - this.x;
    const dy   = player.y - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > VISION_RANGE) return false;

    // Angle check
    const angle = Math.atan2(dy, dx);
    let   diff  = Math.abs(angle - this._facing);
    while (diff > Math.PI) diff -= Math.PI * 2;
    diff = Math.abs(diff);
    if (diff > VISION_ANGLE / 2) return false;

    // LOS check
    return collision.hasLOS(this.x, this.y, player.x, player.y);
  }

  _drawBody(ctx, x, y) {
    const t = this._animTime / 1000;

    this._drawShadow(ctx, x, y);

    // Vision cone
    if (this.isRevealed) {
      const coneColor = this.state === ENEMY_STATE.HUNTING
        ? 'rgba(227,75,85,0.15)'
        : 'rgba(255,220,100,0.1)';

      ctx.fillStyle = coneColor;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, VISION_RANGE * 0.7, this._facing - VISION_ANGLE / 2, this._facing + VISION_ANGLE / 2);
      ctx.closePath();
      ctx.fill();
    }

    // Body
    const color = this.state === ENEMY_STATE.HUNTING ? '#D44040' : '#4A3060';
    ctx.fillStyle = color;
    ctx.fillRect(x - 5, y - 6, 10, 12);

    // Eyes
    const eyeX = x + Math.cos(this._facing) * 4;
    const eyeY = y + Math.sin(this._facing) * 4;
    const ec   = this.state === ENEMY_STATE.HUNTING ? '#FF6060' : '#FFDD44';
    ctx.fillStyle = ec;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 2, 0, Math.PI * 2);
    ctx.fill();

    // Claws
    ctx.strokeStyle = this.state === ENEMY_STATE.HUNTING ? '#E34B55' : '#6A5080';
    ctx.lineWidth   = 1;
    ctx.beginPath();
    ctx.moveTo(x - 5, y - 2);
    ctx.lineTo(x - 8, y - 4);
    ctx.moveTo(x + 5, y - 2);
    ctx.lineTo(x + 8, y - 4);
    ctx.stroke();
  }
}
