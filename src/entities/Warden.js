// ============================================================
// ECHO DUNGEON — Warden
// A slow armoured guard that uses sonar too. Every few seconds
// it sounds its horn: a red ring expands from it. If the ring
// sweeps over the player in line of sight, it hunts them.
// Its pulses also reveal the map — the player can use them.
// ============================================================
import { Enemy, ENEMY_STATE } from './Enemy.js';
import { CONFIG } from '../config.js';
import { spriteStrip, drawFrame, WARDEN_FRAMES, WARDEN_PAL, WARDEN_PAL_HUNT } from './sprites.js';

const PULSE_RADIUS   = 120;
const PULSE_SPEED    = 130;   // px/s
const PULSE_INTERVAL = 4200;
const WARN_TIME      = 700;   // horn glows before each pulse

export class Warden extends Enemy {
  constructor(x, y) {
    super(x, y, 'warden', CONFIG.WARDEN_SPEED);
    this.hw = 5; this.hh = 5;
    this._pulseTimer = PULSE_INTERVAL * Math.random();
    this._ring = null;          // { r, hitPlayer }
    this._lostTimer = 0;
  }

  _updateState(dt, game) {
    const { player, collision, noiseSystem, audio } = game;
    const d = Math.hypot(player.x - this.x, player.y - this.y);

    // ── Horn pulse ──
    this._pulseTimer += dt;
    const interval = this.state === ENEMY_STATE.HUNTING ? PULSE_INTERVAL * 0.6 : PULSE_INTERVAL;
    if (!this._ring && this._pulseTimer >= interval) {
      this._pulseTimer = 0;
      this._ring = { r: 0, hitPlayer: false };
      this.revealedUntil = Math.max(this.revealedUntil, (game.timeMs || 0) + 900);
      if (audio) audio.playEnemyAlert('warden');
    }
    if (this._ring) {
      const ring = this._ring;
      ring.r += PULSE_SPEED * dt * 0.001;
      if (game.fog) game.fog.applySonar(this.x, this.y, ring.r, (game.timeMs || 0) + 1400);
      // Detection when the ring front passes the player
      const zoned = game._zoneAt ? game._zoneAt(player.x, player.y) : null;
      if (!ring.hitPlayer && d <= ring.r && d > ring.r - 18 && !zoned &&
          collision.hasLOS(this.x, this.y, player.x, player.y)) {
        ring.hitPlayer = true;
        if (this.state !== ENEMY_STATE.HUNTING) {
          this.state = ENEMY_STATE.HUNTING;
          this._stateTimer = 0;
          if (audio) audio.playEnemyAlert('stalker');
        }
        this.lastKnownX = player.x; this.lastKnownY = player.y;
      }
      if (ring.r >= PULSE_RADIUS) this._ring = null;
    }

    switch (this.state) {
      case ENEMY_STATE.IDLE:
      case ENEMY_STATE.WANDER: {
        this._wanderTimer += dt;
        if (this._wanderTimer > this._wanderInterval) {
          this._wanderTimer = 0;
          this._wanderInterval = 3000 + Math.random() * 3000;
          this._pickWanderTarget();
          this.state = ENEMY_STATE.WANDER;
        }
        if (this.state === ENEMY_STATE.WANDER &&
            this._moveToward(this._targetX, this._targetY, this.speed, dt, collision)) {
          this.state = ENEMY_STATE.IDLE;
        }
        const ev = noiseSystem.getMostIntenseNear(this.x, this.y, CONFIG.ENEMY_HEAR_DIST.warden);
        if (ev && ev.intensity > 0.4) this.investigate(ev.x, ev.y);
        break;
      }
      case ENEMY_STATE.INVESTIGATING: {
        if (this._moveToward(this._targetX, this._targetY, this.speed * 1.2, dt, collision) || this._stateTimer > 7000) {
          this.state = ENEMY_STATE.RETURNING; this._stateTimer = 0;
        }
        break;
      }
      case ENEMY_STATE.HUNTING: {
        const sees = collision.hasLOS(this.x, this.y, player.x, player.y) && d < 140;
        if (sees) { this.lastKnownX = player.x; this.lastKnownY = player.y; this._lostTimer = 0; }
        else this._lostTimer += dt;
        this._moveToward(this.lastKnownX, this.lastKnownY, this.speed * 1.9, dt, collision);
        if (d < 12 && this.canDamage()) {
          player.takeDamage(1);
          this.applyDamageCd(1100);
        }
        if (this._lostTimer > 2500 || this._stateTimer > 9000) {
          this.state = ENEMY_STATE.RETURNING; this._stateTimer = 0; this._lostTimer = 0;
        }
        break;
      }
      case ENEMY_STATE.RETURNING: {
        if (this._moveToward(this._homeX, this._homeY, this.speed, dt, collision) || this._stateTimer > 9000) {
          this.state = ENEMY_STATE.IDLE; this._stateTimer = 0;
        }
        break;
      }
    }
  }

  /** The horn ring is always visible — it is a warning, not a secret */
  renderAlways(ctx) {
    if (!this.alive) return;
    const charging = !this._ring && this._pulseTimer > PULSE_INTERVAL * (this.state === ENEMY_STATE.HUNTING ? 0.6 : 1) - WARN_TIME;
    if (charging) {
      const a = 0.3 + 0.3 * Math.sin(this._animTime / 60);
      ctx.fillStyle = `rgba(255,177,92,${a.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(this.x, this.y - 11, 4, 0, Math.PI * 2); ctx.fill();
    }
    if (!this._ring) return;
    const r = this._ring.r, a = Math.max(0, 0.75 * (1 - r / PULSE_RADIUS));
    ctx.strokeStyle = `rgba(255,120,70,${a.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(this.x, this.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(255,120,70,${(a * 0.35).toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(this.x, this.y, Math.max(0, r - 8), 0, Math.PI * 2); ctx.stroke();
  }

  _drawBody(ctx, x, y) {
    const hunting = this.state === ENEMY_STATE.HUNTING;
    const strip = hunting
      ? spriteStrip('warden-hunt', WARDEN_FRAMES, WARDEN_PAL_HUNT)
      : spriteStrip('warden', WARDEN_FRAMES, WARDEN_PAL);
    const moving = this.state !== ENEMY_STATE.IDLE;
    const f = moving ? Math.floor(this._animTime / (hunting ? 160 : 320)) % 2 : 0;
    this._drawShadow(ctx, x, y);
    drawFrame(ctx, strip, f, x, y, { footOffset: 7 });
  }
}
