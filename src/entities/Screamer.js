// ============================================================
// ECHO DUNGEON — Screamer Enemy
// Alarm enemy that alerts all nearby enemies
// ============================================================
import { Enemy, ENEMY_STATE } from './Enemy.js';
import { CONFIG } from '../config.js';

const DETECT_RANGE   = 55;
const SCREAM_RANGE   = 180;

export class Screamer extends Enemy {
  constructor(x, y) {
    super(x, y, 'screamer', CONFIG.SCREAMER_SPEED);

    this._screaming    = false;
    this._screamTimer  = 0;
    this._screamCd     = 0;
    this._detectedTimer = 0;
    this._hearRange    = CONFIG.ENEMY_HEAR_DIST.screamer;
  }

  _updateState(dt, game) {
    const { player, noiseSystem, collision, audio, enemies } = game;

    if (this._screamCd > 0) this._screamCd -= dt;

    switch (this.state) {
      case ENEMY_STATE.IDLE:
      case ENEMY_STATE.WANDER: {
        this._wanderTimer += dt;
        if (this._wanderTimer >= this._wanderInterval) {
          this._wanderTimer    = 0;
          this._wanderInterval = 3000 + Math.random() * 4000;
          this._pickWanderTarget(collision);
          this.state = ENEMY_STATE.WANDER;
        }
        if (this.state === ENEMY_STATE.WANDER) {
          this._moveToward(this._targetX, this._targetY, this.speed, dt, collision);
        }

        // Detect player proximity (line of sight not required)
        const dx = player.x - this.x;
        const dy = player.y - this.y;
        if (dx * dx + dy * dy < DETECT_RANGE * DETECT_RANGE) {
          this._detectedTimer += dt;
          if (this._detectedTimer > 500) {
            // Trigger scream
            this._triggerScream(game);
          }
        } else {
          this._detectedTimer = 0;
        }
        break;
      }

      case ENEMY_STATE.ALERT: {
        this._screamTimer += dt;

        if (this._screamTimer < 2000) {
          // Shake in place
          const shake = Math.sin(this._screamTimer * 0.04) * 1.5;
          this.x += shake;
        } else {
          // Scream done
          this._screaming   = false;
          this.state        = ENEMY_STATE.RETURNING;
          this._stateTimer  = 0;
          this._screamCd    = 8000;
        }
        break;
      }

      case ENEMY_STATE.RETURNING: {
        const arrived = this._moveToward(this._homeX, this._homeY, this.speed, dt, collision);
        if (arrived || this._stateTimer > 6000) {
          this.state       = ENEMY_STATE.IDLE;
          this._stateTimer = 0;
        }
        break;
      }
    }
  }

  _triggerScream(game) {
    if (this._screaming || this._screamCd > 0) return;

    this._screaming   = true;
    this._screamTimer = 0;
    this.state        = ENEMY_STATE.ALERT;
    this._detectedTimer = 0;

    // Alert all nearby enemies
    for (const enemy of game.enemies) {
      if (enemy === this || !enemy.alive) continue;
      const dx = this.x - enemy.x;
      const dy = this.y - enemy.y;
      if (dx * dx + dy * dy < SCREAM_RANGE * SCREAM_RANGE) {
        enemy.investigate(game.player.x, game.player.y);
      }
    }

    // Large noise event
    game.noiseSystem.emitNoise(this.x, this.y, 0.9, 'screamer');

    // Audio
    if (game.audio) game.audio.playEnemyAlert('screamer');

    // Camera shake
    if (game.camera) game.camera.shake(5, 500);
  }

  _drawBody(ctx, x, y) {
    const t     = this._animTime / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);

    this._drawShadow(ctx, x, y);

    // Warning ring when screaming
    if (this._screaming) {
      const r = 8 + this._screamTimer * 0.08;
      ctx.strokeStyle = `rgba(227,75,85,${0.6 - this._screamTimer * 0.0003})`;
      ctx.lineWidth   = 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Body (rounder, pale)
    ctx.fillStyle = this._screaming ? '#E34B55' : '#4A1A1A';
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();

    // "Mouth" (always open)
    ctx.fillStyle = '#1A0A0A';
    ctx.beginPath();
    ctx.arc(x, y + 2, 3, 0, Math.PI);
    ctx.fill();

    // Eyes (wide, fear-like)
    ctx.fillStyle = `rgba(227,75,85,${0.7 + pulse * 0.3})`;
    ctx.beginPath();
    ctx.arc(x - 3, y - 2, 2, 0, Math.PI * 2);
    ctx.arc(x + 3, y - 2, 2, 0, Math.PI * 2);
    ctx.fill();

    // Detection indicator
    if (this._detectedTimer > 0 && !this._screaming) {
      const frac = Math.min(1, this._detectedTimer / 500);
      ctx.fillStyle = `rgba(227,75,85,${frac * 0.7})`;
      ctx.fillRect(x - 6, y - 15, 12 * frac, 2);
    }
  }
}
