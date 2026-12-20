// ============================================================
// ECHO DUNGEON — Skitterling
// Tiny, fast pack hunters. They hear even footsteps, but lose
// interest quickly. Spawn in groups of three.
// ============================================================
import { Enemy, ENEMY_STATE } from './Enemy.js';
import { CONFIG } from '../config.js';
import { spriteStrip, drawFrame, SKITTER_FRAMES, SKITTER_PAL, SKITTER_PAL_HUNT } from './sprites.js';

export class Skitterling extends Enemy {
  constructor(x, y) {
    super(x, y, 'skitter', CONFIG.SKITTER_SPEED);
    this.hw = 3; this.hh = 3;
    this._hearRange = CONFIG.ENEMY_HEAR_DIST.skitter;
    this._wanderInterval = 600 + Math.random() * 900;
    this._jitter = Math.random() * Math.PI * 2;
  }

  _updateState(dt, game) {
    const { player, noiseSystem, collision } = game;
    const d = Math.hypot(player.x - this.x, player.y - this.y);
    const ev = noiseSystem.getMostIntenseNear(this.x, this.y, this._hearRange);

    switch (this.state) {
      case ENEMY_STATE.IDLE:
      case ENEMY_STATE.WANDER: {
        this._wanderTimer += dt;
        if (this._wanderTimer > this._wanderInterval) {
          this._wanderTimer = 0;
          this._wanderInterval = 600 + Math.random() * 900;
          this._pickWanderTarget();
          this.state = ENEMY_STATE.WANDER;
        }
        if (this.state === ENEMY_STATE.WANDER &&
            this._moveToward(this._targetX, this._targetY, this.speed * 0.6, dt, collision)) {
          this.state = ENEMY_STATE.IDLE;
        }
        if (ev && ev.intensity > 0.08) this.investigate(ev.x, ev.y);
        break;
      }
      case ENEMY_STATE.INVESTIGATING: {
        // Erratic approach: zig-zag around the target
        this._jitter += dt * 0.012;
        const jx = Math.cos(this._jitter) * 10, jy = Math.sin(this._jitter * 1.3) * 10;
        this._moveToward(this._targetX + jx, this._targetY + jy, this.speed, dt, collision);
        if (ev && ev.intensity > 0.08) { this._targetX = ev.x; this._targetY = ev.y; }
        if (d < 22) { this.state = ENEMY_STATE.HUNTING; this._stateTimer = 0; }
        if (this._stateTimer > 3000) this._giveUp();
        break;
      }
      case ENEMY_STATE.HUNTING: {
        this._moveToward(player.x, player.y, this.speed * 1.25, dt, collision);
        if (d < 9 && this.canDamage()) {
          player.takeDamage(1);
          this.applyDamageCd(1400);
        }
        if (this._stateTimer > 2500 && d > 40) this._giveUp();
        break;
      }
      case ENEMY_STATE.RETURNING: {
        if (this._moveToward(this._homeX, this._homeY, this.speed * 0.6, dt, collision) || this._stateTimer > 5000) {
          this.state = ENEMY_STATE.IDLE; this._stateTimer = 0;
        }
        if (ev && ev.intensity > 0.15) this.investigate(ev.x, ev.y);
        break;
      }
    }
  }

  _giveUp() {
    this.state = ENEMY_STATE.RETURNING;
    this._stateTimer = 0;
  }

  _drawStateIndicator(ctx, x, y) {
    // Smaller marker for small creatures
    if (this.state === ENEMY_STATE.HUNTING) {
      ctx.fillStyle = '#E34B55'; ctx.fillRect(x - 1, y - 10, 2, 3); ctx.fillRect(x - 1, y - 6, 2, 1);
    } else if (this.state === ENEMY_STATE.INVESTIGATING) {
      ctx.fillStyle = '#F5C842'; ctx.fillRect(x - 1, y - 9, 2, 2);
    }
  }

  _drawBody(ctx, x, y) {
    const hunting = this.state === ENEMY_STATE.HUNTING;
    const strip = hunting
      ? spriteStrip('skitter-hunt', SKITTER_FRAMES, SKITTER_PAL_HUNT)
      : spriteStrip('skitter', SKITTER_FRAMES, SKITTER_PAL);
    const f = this.state === ENEMY_STATE.IDLE ? 0 : Math.floor(this._animTime / 70) % 2;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x - 3, y + 3, 6, 1);
    drawFrame(ctx, strip, f, x, y, { footOffset: 3 });
  }
}
