// ============================================================
// ECHO DUNGEON — Stalker Enemy
// Patrols, vision cone, investigates
// ============================================================
import { Enemy, ENEMY_STATE } from './Enemy.js';
import { CONFIG } from '../config.js';
import { spriteStrip, drawFrame, STALKER_FRAMES, STALKER_PAL, STALKER_PAL_HUNT } from './sprites.js';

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
    const hunting = this.state === ENEMY_STATE.HUNTING;
    this._drawShadow(ctx, x, y);

    // Vision cone (only while revealed — the player sees what it sees)
    if (this.isRevealed) {
      ctx.fillStyle = hunting ? 'rgba(227,75,85,0.15)' : 'rgba(255,220,100,0.07)';
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.arc(x, y - 6, VISION_RANGE, this._facing - VISION_ANGLE / 2, this._facing + VISION_ANGLE / 2);
      ctx.closePath();
      ctx.fill();
    }

    const strip = hunting
      ? spriteStrip('stalker-hunt', STALKER_FRAMES, STALKER_PAL_HUNT)
      : spriteStrip('stalker', STALKER_FRAMES, STALKER_PAL);
    const moving = this.state !== ENEMY_STATE.IDLE;
    const f = moving ? Math.floor(this._animTime / (hunting ? 110 : 220)) % 2 : 0;
    const flip = Math.cos(this._facing) < 0;
    drawFrame(ctx, strip, f, x, y, { flip, footOffset: 7 });

    // Single glowing eye, looking where it faces
    const ex = Math.round(x + Math.cos(this._facing) * 2);
    const ey = Math.round(y - 13 + Math.sin(this._facing) * 1);
    ctx.fillStyle = hunting ? '#FF6060' : '#FFDD44';
    ctx.fillRect(ex - 1, ey, 3, 2);
    ctx.fillStyle = hunting ? 'rgba(255,96,96,0.3)' : 'rgba(255,221,68,0.25)';
    ctx.fillRect(ex - 2, ey - 1, 5, 4);
  }
}
