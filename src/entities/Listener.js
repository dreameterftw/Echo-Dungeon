// ============================================================
// ECHO DUNGEON — Listener Enemy
// Blind but very sound-sensitive
// ============================================================
import { Enemy, ENEMY_STATE } from './Enemy.js';
import { CONFIG } from '../config.js';
import { spriteStrip, drawFrame, LISTENER_FRAMES, LISTENER_PAL, LISTENER_PAL_HUNT } from './sprites.js';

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
    const hunting = this.state === ENEMY_STATE.HUNTING;
    const strip = hunting
      ? spriteStrip('listener-hunt', LISTENER_FRAMES, LISTENER_PAL_HUNT)
      : spriteStrip('listener', LISTENER_FRAMES, LISTENER_PAL);
    // Ears flare when it hears something
    const listening = this.state === ENEMY_STATE.INVESTIGATING || hunting;
    const f = listening ? (Math.floor(this._animTime / 120) % 2) : (Math.floor(this._animTime / 600) % 2);
    this._drawShadow(ctx, x, y);
    drawFrame(ctx, strip, f, x, y, { footOffset: 6 });
    // Faint sound-sensing ripples
    if (listening) {
      const r = 8 + (this._animTime % 700) / 70;
      ctx.strokeStyle = `rgba(${hunting ? '227,75,85' : '54,217,245'},${(0.5 - r / 30).toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y - 2, r, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  }
}
