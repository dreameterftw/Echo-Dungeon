// ============================================================
// ECHO DUNGEON — Listener Enemy
// Blind but very sound-sensitive
// ============================================================
import { Enemy, ENEMY_STATE } from './Enemy.js';
import { CONFIG } from '../config.js';

export class Listener extends Enemy {
  constructor(x, y) {
    super(x, y, 'listener', CONFIG.LISTENER_SPEED);

    this._searchRadius = 30;
    this._hearRange    = CONFIG.ENEMY_HEAR_DIST.listener;
    this._alertAlpha   = 0;
  }

  _updateState(dt, game) {
    const { player, noiseSystem, collision, audio } = game;

    switch (this.state) {
      case ENEMY_STATE.IDLE: {
        this._wanderTimer += dt;
        if (this._wanderTimer >= this._wanderInterval) {
          this._wanderTimer    = 0;
          this._wanderInterval = 2000 + Math.random() * 3000;
          this.state           = ENEMY_STATE.WANDER;
          this._pickWanderTarget(collision);
        }

        // Check for nearby noise
        const ev = noiseSystem.getMostIntenseNear(this.x, this.y, this._hearRange);
        if (ev && ev.intensity > 0.1) {
          this.investigate(ev.x, ev.y);
        }
        break;
      }

      case ENEMY_STATE.WANDER: {
        const arrived = this._moveToward(this._targetX, this._targetY, this.speed, dt, collision);
        if (arrived || this._stateTimer > 4000) {
          this.state = ENEMY_STATE.IDLE;
          this._stateTimer = 0;
        }

        const ev = noiseSystem.getMostIntenseNear(this.x, this.y, this._hearRange);
        if (ev && ev.intensity > 0.1) {
          this.investigate(ev.x, ev.y);
        }
        break;
      }

      case ENEMY_STATE.INVESTIGATING: {
        this._moveToward(this._targetX, this._targetY, this.speed * 1.3, dt, collision);

        // Check for new noise
        const ev = noiseSystem.getMostIntenseNear(this.x, this.y, this._hearRange);
        if (ev && ev.intensity > 0.15) {
          this._targetX = ev.x;
          this._targetY = ev.y;
          this.lastKnownX = ev.x;
          this.lastKnownY = ev.y;
        }

        // Check if player is very close (touch-detect since it's blind)
        const dx = player.x - this.x;
        const dy = player.y - this.y;
        if (dx * dx + dy * dy < 20 * 20) {
          this.state   = ENEMY_STATE.HUNTING;
          this._stateTimer = 0;
        }

        // Give up after 6s
        if (this._stateTimer > 6000) {
          this.state       = ENEMY_STATE.RETURNING;
          this._targetX    = this._homeX;
          this._targetY    = this._homeY;
          this._stateTimer = 0;
        }
        break;
      }

      case ENEMY_STATE.HUNTING: {
        // Hunt towards player's known position
        this._targetX = player.x;
        this._targetY = player.y;
        this._moveToward(this._targetX, this._targetY, this.speed * 1.6, dt, collision);

        // Deal damage
        const dx = player.x - this.x;
        const dy = player.y - this.y;
        if (dx * dx + dy * dy < 12 * 12 && this.canDamage()) {
          player.takeDamage(1);
          this.applyDamageCd(800);
          if (audio) audio.playDamage();
        }

        // If player makes no noise for a while, give up
        const ev = noiseSystem.getMostIntenseNear(this.x, this.y, this._hearRange * 1.5);
        if (!ev && this._stateTimer > 3000) {
          this.state       = ENEMY_STATE.RETURNING;
          this._targetX    = this._homeX;
          this._targetY    = this._homeY;
          this._stateTimer = 0;
        }
        break;
      }

      case ENEMY_STATE.RETURNING: {
        const arrived = this._moveToward(this._homeX, this._homeY, this.speed, dt, collision);
        if (arrived || this._stateTimer > 8000) {
          this.state       = ENEMY_STATE.IDLE;
          this._stateTimer = 0;
        }

        const ev = noiseSystem.getMostIntenseNear(this.x, this.y, this._hearRange);
        if (ev && ev.intensity > 0.2) {
          this.investigate(ev.x, ev.y);
        }
        break;
      }
    }
  }

  _drawBody(ctx, x, y) {
    const t     = this._animTime / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);

    this._drawShadow(ctx, x, y);

    // "Ear" appendages (listening tendrils)
    ctx.strokeStyle = `rgba(54,217,245,${0.3 + pulse * 0.3})`;
    ctx.lineWidth   = 1;
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2 + t * 0.5;
      const len   = 6 + pulse * 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      ctx.stroke();
    }

    // Body
    ctx.fillStyle = this.state === ENEMY_STATE.HUNTING ? '#E34B55' : '#2A5A6A';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();

    // Head detail
    ctx.fillStyle = '#1E404D';
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();

    // "Ears" / sound detectors
    ctx.fillStyle = `rgba(54,217,245,${0.6 + pulse * 0.3})`;
    ctx.fillRect(x - 7, y - 2, 2, 4);
    ctx.fillRect(x + 5, y - 2, 2, 4);
  }
}
