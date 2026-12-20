// ============================================================
// ECHO DUNGEON — The Resonance (Boss)
// Sound-imitation boss that learns from the player
// ============================================================
import { Enemy, ENEMY_STATE } from './Enemy.js';
import { CONFIG } from '../config.js';

const BOSS_STATE = {
  DORMANT:    'dormant',
  AWAKENING:  'awakening',
  IMITATE:    'imitate',
  LURE:       'lure',
  PHASE2:     'phase2',
  VULNERABLE: 'vulnerable',
  DEFEATED:   'defeated',
};

export class Boss extends Enemy {
  constructor(x, y) {
    super(x, y, 'boss', 30);

    this.maxHealth     = 3;
    this.health        = 3;
    this.phase         = 1;

    this._bossState    = BOSS_STATE.DORMANT;
    this._stateTimer   = 0;
    this._pulseCopies  = [];   // fake pulses it emits
    this._crystalsActivated = 0;
    this._targetCrystals    = 3;
    this._silenceTimer      = 0;

    // Track player pulse history to imitate
    this._playerPulseLog   = [];
    this._imitateTimer     = 0;
    this._imitateInterval  = 2500;

    this._alpha = 0.0;
    this.revealedUntil = Infinity;  // Always visible once awakened
  }

  get isDefeated() { return this._bossState === BOSS_STATE.DEFEATED; }

  awaken() {
    this._bossState = BOSS_STATE.AWAKENING;
    this._stateTimer = 0;
  }

  onPlayerPulse(x, y, strength, timeMs) {
    // Learn from player's pulses
    this._playerPulseLog.push({ x, y, strength, time: timeMs });
    if (this._playerPulseLog.length > 8) this._playerPulseLog.shift();
  }

  activateCrystal() {
    this._crystalsActivated++;

    // On first activation, reveal boss
    if (this._crystalsActivated === 1 && this._bossState === BOSS_STATE.DORMANT) {
      this.awaken();
    }

    // Check phase transition
    if (this._crystalsActivated >= this._targetCrystals) {
      this.takeBossDamage();
    }
  }

  takeBossDamage() {
    if (this._bossState === BOSS_STATE.DEFEATED) return;

    this.health--;
    this._crystalsActivated = 0;
    this._pulseCopies       = [];

    if (this.health <= 0) {
      this._bossState  = BOSS_STATE.DEFEATED;
      this._stateTimer = 0;
    } else {
      this._bossState  = BOSS_STATE.VULNERABLE;
      this._stateTimer = 0;
      this.phase++;
      // Adjust imitation speed
      this._imitateInterval = Math.max(1000, 2500 - (this.phase - 1) * 500);
    }
  }

  _updateState(dt, game) {
    this._stateTimer += dt;
    const { player, sonarSystem, noiseSystem, camera, audio } = game;

    // Update alpha (visibility)
    const targetAlpha = this._bossState === BOSS_STATE.DORMANT ? 0 : 1;
    this._alpha += (targetAlpha - this._alpha) * 0.05;

    switch (this._bossState) {
      case BOSS_STATE.DORMANT: break;

      case BOSS_STATE.AWAKENING: {
        if (this._stateTimer > 2000) {
          this._bossState  = BOSS_STATE.IMITATE;
          this._stateTimer = 0;
          if (audio) audio.playEcho(0);

          // Boss intro text: "...hi" if player has been silent
          if (noiseSystem.totalNoise < 0.5 && game.story) {
            game.story.queueMessage({
              text:  '"...hi"',
              type:  'transmission',
              timer: 3000,
            });
          }
        }
        break;
      }

      case BOSS_STATE.IMITATE: {
        this._imitateTimer += dt;
        if (this._imitateTimer >= this._imitateInterval && this._playerPulseLog.length > 0) {
          this._imitateTimer = 0;
          // Pick a remembered pulse
          const log = this._playerPulseLog[Math.floor(Math.random() * this._playerPulseLog.length)];
          // Emit with slight offset
          const angle = Math.random() * Math.PI * 2;
          const dist  = 20 + Math.random() * 50;
          const ex = log.x + Math.cos(angle) * dist;
          const ey = log.y + Math.sin(angle) * dist;
          sonarSystem.emitFakeEcho(ex, ey, game.timeMs || 0);
          noiseSystem.emitNoise(ex, ey, 0.4, 'boss_echo');
        }

        // Move towards player slowly
        const dx = player.x - this.x;
        const dy = player.y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 50) {
          this._moveToward(player.x, player.y, this.speed, dt, game.collision);
        }

        // Phase 2: also emit lure
        if (this.phase >= 2 && this._stateTimer > 5000) {
          this._bossState  = BOSS_STATE.LURE;
          this._stateTimer = 0;
        }
        break;
      }

      case BOSS_STATE.LURE: {
        // Create a false trail of echoes leading away from safe path
        this._imitateTimer += dt;
        if (this._imitateTimer >= 1200) {
          this._imitateTimer = 0;
          // Lure pulse at a random position near the edge
          const angle = Math.random() * Math.PI * 2;
          const lx = player.x + Math.cos(angle) * 120;
          const ly = player.y + Math.sin(angle) * 120;
          sonarSystem.emitFakeEcho(lx, ly, game.timeMs || 0);
        }

        if (this._stateTimer > 4000) {
          this._bossState  = BOSS_STATE.IMITATE;
          this._stateTimer = 0;
        }
        break;
      }

      case BOSS_STATE.VULNERABLE: {
        // Briefly stunned — flash
        if (this._stateTimer > 3000) {
          this._bossState  = BOSS_STATE.IMITATE;
          this._stateTimer = 0;
        }

        if (audio && this._stateTimer < 100) audio.playCrystal(0.5);
        break;
      }

      case BOSS_STATE.DEFEATED: {
        // Die animation
        if (this._stateTimer > 3000) {
          this.alive = false;
        }
        break;
      }
    }
  }

  _drawStateIndicator() { /* boss shows its own core orbs */ }

  _drawBody(ctx, x, y) {
    if (this._alpha < 0.01) return;

    const t     = this._animTime / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2);

    ctx.globalAlpha = this._alpha;

    // Outer glow
    const outerGrad = ctx.createRadialGradient(x, y, 10, x, y, 35);
    outerGrad.addColorStop(0, `rgba(138,104,199,${0.15 + pulse * 0.1})`);
    outerGrad.addColorStop(1,  'rgba(0,0,0,0)');
    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.arc(x, y, 35, 0, Math.PI * 2);
    ctx.fill();

    // Vulnerable flash
    if (this._bossState === BOSS_STATE.VULNERABLE) {
      const vFlash = Math.sin(t * 20) > 0 ? 0.9 : 0.1;
      ctx.fillStyle = `rgba(255,255,255,${vFlash * 0.3})`;
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Core body
    const coreColor = this._bossState === BOSS_STATE.DEFEATED
      ? '#333' : `rgba(100,70,170,${0.7 + pulse * 0.2})`;
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.fill();

    // Echo rings
    for (let i = 0; i < 3; i++) {
      const r = 15 + i * 7 + Math.sin(t * 2 + i) * 3;
      ctx.strokeStyle = `rgba(138,104,199,${0.3 - i * 0.08})`;
      ctx.lineWidth   = 1;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // "Eyes" — mirrors of player's pulses
    const eyeAlpha = 0.6 + pulse * 0.3;
    ctx.fillStyle = `rgba(54,217,245,${eyeAlpha})`;
    ctx.beginPath();
    ctx.arc(x - 4, y - 2, 2.5, 0, Math.PI * 2);
    ctx.arc(x + 4, y - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Health orbs
    if (this._bossState !== BOSS_STATE.DORMANT && this._bossState !== BOSS_STATE.DEFEATED) {
      for (let i = 0; i < this.maxHealth; i++) {
        const hx = x - 8 + i * 8;
        const hy = y - 22;
        ctx.fillStyle = i < this.health ? '#8A68C7' : '#333';
        ctx.beginPath();
        ctx.arc(hx, hy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
  }
}
