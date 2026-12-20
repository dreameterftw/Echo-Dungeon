// ============================================================
// ECHO DUNGEON — Screamer Enemy
// Alarm enemy that alerts all nearby enemies
// ============================================================
import { Enemy, ENEMY_STATE } from './Enemy.js';
import { CONFIG } from '../config.js';
import { spriteStrip, drawFrame, SCREAMER_FRAMES, SCREAMER_PAL, SCREAMER_PAL_ALERT } from './sprites.js';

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
          this._shakeOff = Math.sin(this._screamTimer * 0.04) * 1.5;   // visual only
        } else {
          // Scream done
          this._screaming   = false;
          this._shakeOff    = 0;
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
    this._drawShadow(ctx, x, y);

    // Shockwave rings while screaming
    if (this._screaming) {
      for (let k = 0; k < 2; k++) {
        const r = 8 + ((this._screamTimer + k * 350) % 700) * 0.12;
        ctx.strokeStyle = `rgba(227,75,85,${Math.max(0, 0.7 - r / 100).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    const strip = this._screaming
      ? spriteStrip('screamer-alert', SCREAMER_FRAMES, SCREAMER_PAL_ALERT)
      : spriteStrip('screamer', SCREAMER_FRAMES, SCREAMER_PAL);
    const f = this._screaming ? 1 : 0;
    // Idle "breathing": the sac swells
    const breathe = this._screaming ? 0 : Math.round(Math.sin(this._animTime / 400));
    drawFrame(ctx, strip, f, x + Math.round(this._shakeOff || 0), y + breathe * 0.5, { footOffset: 6 });

    // Noticing meter
    if (this._detectedTimer > 0 && !this._screaming) {
      const frac = Math.min(1, this._detectedTimer / 500);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x - 7, y - 16, 14, 3);
      ctx.fillStyle = `rgba(227,75,85,${(0.5 + frac * 0.5).toFixed(2)})`;
      ctx.fillRect(x - 6, y - 15, Math.round(12 * frac), 1);
    }
  }
}
