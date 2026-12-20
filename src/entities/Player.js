// ============================================================
// ECHO DUNGEON — Player
// Movement, sonar, health, class abilities
// ============================================================
import { CONFIG } from '../config.js';
import { TILE }   from '../world/DungeonGenerator.js';

const CLASS_DATA = {
  sneak: {
    name: 'Sneak',
    moveNoiseMult: 0.4,
    stones: 5,
    ability: 'silentPulse',
    pulseRadiusMult: 0.8,
    description: 'Generates less movement noise. Has a silent short-range pulse.',
    color: '#4CAF50',
  },
  scout: {
    name: 'Scout',
    moveNoiseMult: 1.0,
    stones: 3,
    ability: 'widePulse',
    pulseRadiusMult: 1.35,
    description: 'Increased sonar range. Can reveal a wider area.',
    color: '#36D9F5',
  },
  trickster: {
    name: 'Trickster',
    moveNoiseMult: 0.8,
    stones: 8,
    ability: 'decoyEcho',
    pulseRadiusMult: 1.0,
    description: 'More stones. Can create a decoy echo.',
    color: '#8A68C7',
  },
};

export class Player {
  constructor(x, y, selectedClass = 'scout') {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;

    this.selectedClass = selectedClass;
    this.classData     = CLASS_DATA[selectedClass] || CLASS_DATA.scout;

    this.health     = CONFIG.PLAYER_HEALTH;
    this.maxHealth  = CONFIG.PLAYER_HEALTH;
    this.alive      = true;
    this.hasKey     = false;
    this.score      = 0;

    // Stones
    this.stonesRemaining = this.classData.stones;
    this.maxStones       = this.classData.stones;

    // Invincibility frames
    this._iframeTimer = 0;
    this.isInvincible = false;

    // Footstep noise timer
    this._footstepTimer = 0;
    this._footstepInterval = 320;

    // Animation
    this._animTime  = 0;
    this._moving    = false;
    this._facing    = 'right';   // 'left', 'right'
    this._frameIdx  = 0;
    this._frameTimer = 0;

    // Ability cooldown
    this._abilityCd = 0;

    // Half-extents for collision
    this.hw = 5;
    this.hh = 5;

    // Interaction prompt
    this.nearInteractable = null;
  }

  // ── Update ───────────────────────────────────────────────

  update(dt, input, collision, noiseSystem, sonarSystem, timeMs, openDoors) {
    if (!this.alive) return;

    // Ability cooldown
    if (this._abilityCd > 0) this._abilityCd -= dt;

    // Iframe countdown
    if (this._iframeTimer > 0) {
      this._iframeTimer -= dt;
      this.isInvincible = this._iframeTimer > 0;
    }

    // Movement
    const { dx, dy } = input.getMovement();
    this._moving = dx !== 0 || dy !== 0;
    if (this._moving && dy > 0) this._facing = 'down';
    else if (this._moving && dy < 0) this._facing = 'up';
    else if (this._moving && dx > 0) this._facing = 'right';
    else if (this._moving && dx < 0) this._facing = 'left';

    const speed = CONFIG.PLAYER_SPEED;
    const moveDelta = { x: dx * speed * dt * 0.001, y: dy * speed * dt * 0.001 };

    const result = collision.move(
      this.x, this.y,
      moveDelta.x, moveDelta.y,
      this.hw, this.hh,
      openDoors
    );
    this.x = result.x;
    this.y = result.y;

    // Footstep noise
    if (this._moving) {
      this._footstepTimer += dt;
      if (this._footstepTimer >= this._footstepInterval) {
        this._footstepTimer = 0;
        const noiseAmt = 0.04 * this.classData.moveNoiseMult;
        noiseSystem.emitNoise(this.x, this.y, noiseAmt, 'footstep');
      }
    } else {
      this._footstepTimer = 0;
    }

    // Animation frame
    this._animTime += dt;
    this._frameTimer += dt;
    if (this._frameTimer >= 150) {
      this._frameTimer = 0;
      this._frameIdx   = (this._frameIdx + 1) % 4;
    }

    // Sonar actions
    if (input.wasPressed('pulseWhisper')) {
      let r = sonarSystem.emitPulse(this.x, this.y, 'whisper', timeMs);
      // Sneak: silent pulse
      if (this.selectedClass === 'sneak' && r) {
        // override noise level (already applied) — sneak pulse makes no noise
        noiseSystem._events = noiseSystem._events.filter(e => e.source !== 'pulse_whisper' || e.age < 50);
      }
    }
    if (input.wasPressed('pulseNormal')) {
      const mult = this.classData.pulseRadiusMult;
      sonarSystem.emitPulse(this.x, this.y, 'normal', timeMs);
    }
    if (input.wasPressed('pulseScream')) {
      sonarSystem.emitPulse(this.x, this.y, 'scream', timeMs);
    }

    // Check interactable tiles
    this.nearInteractable = collision.getInteractableTile(this.x, this.y);
  }

  // ── Actions ──────────────────────────────────────────────

  takeDamage(amount = 1) {
    if (this.isInvincible || !this.alive) return false;
    this.health -= amount;
    this._iframeTimer = CONFIG.PLAYER_IFRAMES;
    this.isInvincible = true;
    if (this.health <= 0) {
      this.health = 0;
      this.alive  = false;
    }
    return true;
  }

  heal(amount = 1) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  pickupKey() {
    this.hasKey = true;
  }

  useKey() {
    if (!this.hasKey) return false;
    this.hasKey = false;
    return true;
  }

  throwStone() {
    if (this.stonesRemaining <= 0) return null;
    this.stonesRemaining--;
    return { x: this.x, y: this.y };
  }

  useAbility(noiseSystem, sonarSystem, timeMs) {
    if (this._abilityCd > 0) return false;

    switch (this.selectedClass) {
      case 'sneak':
        sonarSystem.emitPulse(this.x, this.y, 'whisper', timeMs);
        this._abilityCd = 2000;
        return true;
      case 'scout':
        // Wide pulse: temporarily double radius
        sonarSystem.emitPulse(this.x, this.y, 'scream', timeMs);
        this._abilityCd = 8000;
        return true;
      case 'trickster':
        // Decoy echo at a random nearby location
        const angle = Math.random() * Math.PI * 2;
        const dist  = 60 + Math.random() * 60;
        sonarSystem.emitFakeEcho(
          this.x + Math.cos(angle) * dist,
          this.y + Math.sin(angle) * dist,
          timeMs
        );
        this._abilityCd = 5000;
        return true;
    }
    return false;
  }

  get abilityCooldownFraction() {
    // 0 = ready, 1 = full cooldown
    const maxCd = { sneak: 2000, scout: 8000, trickster: 5000 };
    const max   = maxCd[this.selectedClass] || 5000;
    return Math.min(1, this._abilityCd / max);
  }

  // ── Render ───────────────────────────────────────────────

  render(ctx) {
    if (!this.alive) return;

    const x  = Math.round(this.x);
    const y  = Math.round(this.y);
    const t  = this._animTime / 1000;
    const bobY = this._moving ? Math.sin(t * 8) * 1 : 0;

    // Iframe blink
    if (this.isInvincible && Math.floor(this._animTime / 100) % 2 === 0) {
      return;
    }

    const color = this.classData.color;

    ctx.save();
    ctx.translate(x, y + bobY);
    if (this._facing === 'left') ctx.scale(-1, 1);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 5, 2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.fillStyle = color;
    ctx.fillRect(-4, -6, 8, 9);

    // Head
    ctx.fillStyle = '#D4A574';
    ctx.fillRect(-3, -11, 6, 6);

    // Eyes
    ctx.fillStyle = '#1A1A2E';
    ctx.fillRect(-2, -9, 1, 1);
    ctx.fillRect(2,  -9, 1, 1);

    // Legs (walk animation)
    if (this._moving) {
      const legPhase = Math.sin(t * 8);
      ctx.fillStyle = '#1A2535';
      ctx.fillRect(-3, 3, 2, 3 + legPhase);
      ctx.fillRect(1,  3, 2, 3 - legPhase);
    } else {
      ctx.fillStyle = '#1A2535';
      ctx.fillRect(-3, 3, 2, 3);
      ctx.fillRect(1,  3, 2, 3);
    }

    // Lantern glow indicator
    ctx.fillStyle = 'rgba(255,200,80,0.7)';
    ctx.beginPath();
    ctx.arc(4, -4, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Key indicator
    if (this.hasKey) {
      ctx.fillStyle = '#F5C842';
      ctx.fillRect(-6, -8, 2, 4);
    }

    ctx.restore();
  }

  renderHint(ctx) {
    if (!this.nearInteractable) return;

    const sx = Math.round(this.x);
    const sy = Math.round(this.y);

    const tileNames = {
      3: 'DOOR (need key)',
      4: 'EXIT',
      7: 'CRYSTAL',
      9: 'KEY',
    };
    const { tile } = this.nearInteractable;
    const label = tileNames[tile] || 'INTERACT';

    ctx.font      = '6px Courier New';
    ctx.fillStyle = '#E8EDF5';
    ctx.textAlign = 'center';
    ctx.fillText(`[E] ${label}`, sx, sy - 15);
    ctx.textAlign = 'left';
  }

  static getClassData(cls) {
    return CLASS_DATA[cls] || CLASS_DATA.scout;
  }

  static getAllClasses() {
    return Object.entries(CLASS_DATA).map(([id, data]) => ({ id, ...data }));
  }
}
