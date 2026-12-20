// ============================================================
// ECHO DUNGEON — Mimic
// Disguised as a supply chest (even when sonar reveals it).
// Lunges when the player gets close or something loud happens
// right next to it, then settles down again wherever it ends up.
// Tell: real chests show an "[E] Open" prompt. Mimics don't.
// ============================================================
import { Enemy, ENEMY_STATE } from './Enemy.js';
import { CONFIG } from '../config.js';
import { spriteStrip, drawFrame, MIMIC_FRAMES, MIMIC_PAL } from './sprites.js';

const TRIGGER_DIST = 26;
const LUNGE_TIME   = 2600;

export class Mimic extends Enemy {
  constructor(x, y) {
    super(x, y, 'mimic', CONFIG.MIMIC_SPEED);
    this.hw = 5; this.hh = 4;
    this.revealedOnce = false;
  }

  /** True while it still looks like a chest */
  get disguised() {
    return this.state === ENEMY_STATE.IDLE || this.state === ENEMY_STATE.RETURNING;
  }

  // Mimics are patient: alarms and noises far away don't move them
  investigate() {}

  _updateState(dt, game) {
    const { player, noiseSystem, collision, audio } = game;
    const dx = player.x - this.x, dy = player.y - this.y;
    const d  = Math.hypot(dx, dy);

    switch (this.state) {
      case ENEMY_STATE.IDLE: {
        const ev = noiseSystem.getMostIntenseNear(this.x, this.y, 50);
        if (d < TRIGGER_DIST || (ev && ev.intensity > 0.5 && Math.hypot(ev.x - this.x, ev.y - this.y) < 40)) {
          this.state = ENEMY_STATE.HUNTING;
          this._stateTimer = 0;
          if (audio) audio.playEnemyAlert('mimic');
          if (game.camera) game.camera.shake(3, 250);
        }
        break;
      }
      case ENEMY_STATE.HUNTING: {
        this._moveToward(player.x, player.y, this.speed, dt, collision);
        if (d < 11 && this.canDamage()) {
          player.takeDamage(1);
          this.applyDamageCd(900);
        }
        if (this._stateTimer > LUNGE_TIME) {
          this.state = ENEMY_STATE.RETURNING;   // snaps shut and settles
          this._stateTimer = 0;
        }
        break;
      }
      case ENEMY_STATE.RETURNING: {
        // Re-disguise after a moment, right where it stopped
        if (this._stateTimer > 1500) { this.state = ENEMY_STATE.IDLE; this._stateTimer = 0; }
        break;
      }
    }
  }

  _drawStateIndicator(ctx, x, y) {
    if (this.state === ENEMY_STATE.HUNTING) super._drawStateIndicator(ctx, x, y);
  }

  _drawBody(ctx, x, y) {
    const strip = spriteStrip('mimic', MIMIC_FRAMES, MIMIC_PAL);
    if (this.disguised) {
      // Same glow as a real chest, but no prompt — and once in a long while, it breathes
      const g = 0.12 + 0.08 * Math.sin(this._animTime / 300);
      ctx.fillStyle = `rgba(245,200,66,${g.toFixed(2)})`;
      ctx.fillRect(x - 8, y - 6, 16, 14);
      const breathe = (this._animTime % 5000) < 200 ? -1 : 0;
      drawFrame(ctx, strip, 0, x, y + breathe, { footOffset: 6 });
    } else {
      const chomp = Math.floor(this._animTime / 90) % 2;
      drawFrame(ctx, strip, chomp ? 1 : 0, x, y, { footOffset: 6 });
    }
  }
}
