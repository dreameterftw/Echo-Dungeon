// ============================================================
// ECHO DUNGEON — Player
// Movement, footstep noise, health, class abilities, sprite
// ============================================================
import { CONFIG } from '../config.js';

const CLASS_DATA = {
  sneak: {
    name: 'Sneak',
    moveNoiseMult: 0.4,
    stones: 3,
    ability: 'silentPulse',
    abilityName: 'Silent Pulse',
    abilityCd: 4000,
    abilityCharges: 3,
    pulseRadiusMult: 0.9,
    description: 'Footsteps are nearly silent. Ability: a pulse that makes no noise at all.',
    tag: 'Stealth',
    color: '#4CC38A',
    dark:  '#2B7552',
  },
  scout: {
    name: 'Scout',
    moveNoiseMult: 1.0,
    stones: 2,
    ability: 'widePulse',
    abilityName: 'Deep Sonar',
    abilityCd: 12000,
    abilityCharges: 2,
    pulseRadiusMult: 1.3,
    description: 'All pulses reach 30% further. Ability: a huge reveal at normal-pulse noise.',
    tag: 'Exploration',
    color: '#36D9F5',
    dark:  '#1D7F94',
  },
  trickster: {
    name: 'Trickster',
    moveNoiseMult: 0.9,
    stones: 5,
    ability: 'decoyEcho',
    abilityName: 'Decoy Echo',
    abilityCd: 8000,
    abilityCharges: 3,
    pulseRadiusMult: 1.0,
    description: 'Starts with 5 stones. Ability: throw your voice — a decoy sound where you aim.',
    tag: 'Manipulation',
    color: '#A585E0',
    dark:  '#5E4691',
  },
};

// ── Procedural pixel sprite ─────────────────────────────────
// k outline, C cloak dark, c cloak, e glowing eyes, s skin, b boots, l lantern
const SPRITES = {
  down: [
    '....kkkk....',
    '...kCCCCk...',
    '..kCccccCk..',
    '..kcCkkCck..',
    '..kckeekck..',
    '..kcCkkCck..',
    '...kcccck...',
    '..kCccccCk..',
    '.kCccccccCk.',
    '.kcCccccCck.',
    '.kscCccCcsk.',
    '..kccccccl..',
    '..kCCCCCCkl.',
  ],
  up: [
    '....kkkk....',
    '...kCCCCk...',
    '..kCccccCk..',
    '..kcCcccck..',
    '..kccCccck..',
    '..kcccCcck..',
    '...kcccck...',
    '..kCccccCk..',
    '.kCccccccCk.',
    '.kcCccccCck.',
    '.kscccccccsk',
    '.lkccccccck.',
    'l.kCCCCCCk..',
  ],
  side: [
    '....kkkk....',
    '...kCCCCk...',
    '..kCcccccCk.',
    '..kccccCkkk.',
    '..kcccCksek.',
    '..kccccCkkk.',
    '...kccccck..',
    '..kCcccccCk.',
    '..kCcccccck.',
    '..kcCccccsk.',
    '..kccCccclk.',
    '..kccccccl..',
    '..kCCCCCCk..',
  ],
};
const LEGS = [
  ['...kbk.kbk..', '...kbk.kbk..', '...kk...kk..'],
  ['...kbk.kbk..', '...kk..kbk..', '........kk..'],
  ['...kbk.kbk..', '...kbk..kk..', '...kk.......'],
];

const _spriteCache = new Map();
function getSpriteSheet(cls) {
  if (_spriteCache.has(cls.name)) return _spriteCache.get(cls.name);
  const W = 12, H = 16;
  const dirs = ['down', 'up', 'side'];
  const canvas = document.createElement('canvas');
  canvas.width = W * 3; canvas.height = H * 3;
  const g = canvas.getContext('2d');
  const pal = {
    k: '#07090E', C: cls.dark, c: cls.color, e: '#BFF6FF', s: '#C99A6E',
    b: '#1A2535', l: '#F5C842',
  };
  dirs.forEach((dir, di) => {
    for (let f = 0; f < 3; f++) {
      const rows = SPRITES[dir].concat(LEGS[f]);
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length && x < W; x++) {
          const col = pal[row[x]];
          if (!col) continue;
          g.fillStyle = col;
          g.fillRect(f * W + x, di * H + y, 1, 1);
        }
      });
    }
  });
  _spriteCache.set(cls.name, canvas);
  return canvas;
}

export class Player {
  constructor(x, y, selectedClass = 'scout') {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;

    this.selectedClass = CLASS_DATA[selectedClass] ? selectedClass : 'scout';
    this.classData     = CLASS_DATA[this.selectedClass];

    this.health     = CONFIG.PLAYER_HEALTH;
    this.maxHealth  = CONFIG.PLAYER_HEALTH;
    this.alive      = true;
    this.hasKey     = false;
    this.damageTaken = 0;

    this.stonesRemaining = this.classData.stones;
    this.abilityCharges  = this.classData.abilityCharges;   // per floor
    this.screamCharges   = CONFIG.SCREAM_CHARGES;            // per floor
    this.maxStones       = this.classData.stones;
    this.noiseLevel      = 0;   // mirrored from NoiseSystem for HUD/contract

    this._iframeTimer = 0;
    this.isInvincible = false;

    this._footstepTimer    = 0;
    this._footstepInterval = 330;

    this._animTime   = 0;
    this._moving     = false;
    this._facing     = 'down';
    this._flip       = false;
    this._frameIdx   = 0;
    this._frameTimer = 0;
    this.aimX = 0; this.aimY = 1;   // last movement direction

    this._abilityCd = 0;
    this.hw = 4;
    this.hh = 4;
    this.nearInteractable = null;
    this.speedMult = 1;
  }

  // ── Update (movement + footsteps) ────────────────────────

  update(dt, input, collision, noiseSystem, audio) {
    if (!this.alive) return;

    if (this._abilityCd > 0) this._abilityCd -= dt;
    if (this._iframeTimer > 0) {
      this._iframeTimer -= dt;
      this.isInvincible = this._iframeTimer > 0;
    }

    const { dx, dy } = input.getMovement();
    this._moving = dx !== 0 || dy !== 0;
    if (this._moving) {
      const len = Math.hypot(dx, dy);
      this.aimX = dx / len; this.aimY = dy / len;
      if (Math.abs(dx) > Math.abs(dy)) { this._facing = 'side'; this._flip = dx < 0; }
      else this._facing = dy > 0 ? 'down' : 'up';
    }

    const speed = CONFIG.PLAYER_SPEED * this.speedMult;
    this.vx = dx * speed;
    this.vy = dy * speed;
    const r = collision.move(this.x, this.y, this.vx * dt * 0.001, this.vy * dt * 0.001, this.hw, this.hh);
    this.x = r.x;
    this.y = r.y;

    // Footsteps make (class-dependent) noise
    if (this._moving) {
      this._footstepTimer += dt;
      if (this._footstepTimer >= this._footstepInterval) {
        this._footstepTimer = 0;
        noiseSystem.emitNoise(this.x, this.y, 0.12 * this.classData.moveNoiseMult, 'footstep');
        if (audio && this.classData.moveNoiseMult > 0.5) audio.playFootstep();
      }
    } else {
      this._footstepTimer = this._footstepInterval * 0.7;
    }

    this._animTime += dt;
    this._frameTimer += dt;
    if (this._frameTimer >= 140) {
      this._frameTimer = 0;
      this._frameIdx = (this._frameIdx + 1) % 4;
    }

    this.nearInteractable = collision.getInteractableTile(this.x, this.y);
  }

  // ── Actions ──────────────────────────────────────────────

  /** Emit a sonar pulse of the given strength, applying class modifiers */
  emitPulse(strength, sonarSystem, timeMs) {
    if (!this.alive) return false;
    if (strength === 'scream' && this.screamCharges <= 0) return 'hoarse';
    const p = sonarSystem.emitPulse(this.x, this.y, strength, timeMs, {
      radiusMult: this.classData.pulseRadiusMult,
    });
    if (p && strength === 'scream') this.screamCharges--;
    return p;
  }

  takeDamage(amount = 1) {
    if (this.isInvincible || !this.alive) return false;
    this.health -= amount;
    this.damageTaken += amount;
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

  pickupKey() { this.hasKey = true; }

  useKey() {
    if (!this.hasKey) return false;
    this.hasKey = false;
    return true;
  }

  /** Consumes a stone; returns origin or null if none left */
  throwStone() {
    if (this.stonesRemaining <= 0 || !this.alive) return null;
    this.stonesRemaining--;
    return { x: this.x, y: this.y };
  }

  /**
   * Class ability. aim = world target {x,y} (used by Trickster).
   * Returns a short label for feedback, or false if on cooldown.
   */
  useAbility(noiseSystem, sonarSystem, timeMs, aim) {
    if (!this.alive) return false;
    if (this.abilityCharges <= 0) return 'empty';
    if (this._abilityCd > 0) return false;
    this._abilityCd = this.classData.abilityCd;
    this.abilityCharges--;

    switch (this.selectedClass) {
      case 'sneak':
        sonarSystem.emitPulse(this.x, this.y, 'whisper', timeMs,
          { radiusMult: 1.35, noiseMult: 0, silent: true, ignoreCooldown: true });
        return 'Silent pulse';
      case 'scout': {
        const p = sonarSystem.emitPulse(this.x, this.y, 'scream', timeMs,
          { radiusMult: 1.5, noiseMult: 0.6, ignoreCooldown: true });
        if (p) p.rgb = sonarSystem.palette.whisper;
        return 'Deep sonar';
      }
      case 'trickster': {
        let tx = aim ? aim.x : this.x + this.aimX * 100;
        let ty = aim ? aim.y : this.y + this.aimY * 100;
        const d = Math.hypot(tx - this.x, ty - this.y);
        if (d > 140) { tx = this.x + (tx - this.x) / d * 140; ty = this.y + (ty - this.y) / d * 140; }
        sonarSystem.emitFakeEcho(tx, ty, timeMs, { rgb: sonarSystem.palette.normal, radius: 70, kind: 'decoy' });
        noiseSystem.emitNoise(tx, ty, 0.75, 'decoy');
        return 'Decoy echo';
      }
    }
    return false;
  }

  get abilityCooldownFraction() {
    if (this.abilityCharges <= 0) return 1;
    return Math.max(0, Math.min(1, this._abilityCd / this.classData.abilityCd));
  }

  // ── Render ───────────────────────────────────────────────

  render(ctx) {
    if (!this.alive) return;
    if (this.isInvincible && Math.floor(this._animTime / 90) % 2 === 0) return;

    const x = Math.round(this.x);
    const y = Math.round(this.y);
    const sheet = getSpriteSheet(this.classData);
    const di = this._facing === 'down' ? 0 : this._facing === 'up' ? 1 : 2;
    const f  = this._moving ? [1, 0, 2, 0][this._frameIdx] : 0;
    const bob = this._moving && (this._frameIdx % 2 === 1) ? -1 : 0;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x - 4, y + 5, 8, 2);
    ctx.fillRect(x - 3, y + 7, 6, 1);

    ctx.save();
    ctx.translate(x, y + bob);
    if (this._flip && di === 2) ctx.scale(-1, 1);
    ctx.drawImage(sheet, f * 12, di * 16, 12, 16, -6, -12, 12, 16);
    ctx.restore();

    if (this.hasKey) {
      ctx.fillStyle = '#F5C842';
      ctx.fillRect(x + 5, y - 13, 3, 2);
      ctx.fillRect(x + 7, y - 11, 1, 2);
    }
  }

  static getClassData(cls) {
    return CLASS_DATA[cls] || CLASS_DATA.scout;
  }

  static getSpriteSheet(cls) {
    return getSpriteSheet(CLASS_DATA[cls] || CLASS_DATA.scout);
  }

  static getAllClasses() {
    return Object.entries(CLASS_DATA).map(([id, data]) => ({ id, ...data }));
  }
}
