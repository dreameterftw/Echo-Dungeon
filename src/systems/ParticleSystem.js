// ============================================================
// ECHO DUNGEON — ParticleSystem
// Lightweight particle effects
// ============================================================

const MAX_PARTICLES = 300;

export class ParticleSystem {
  constructor() {
    this._particles = [];
  }

  update(dt) {
    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this._particles.splice(i, 1);
        continue;
      }
      p.x  += p.vx * dt * 0.001;
      p.y  += p.vy * dt * 0.001;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.vy += p.gravity * dt * 0.001;
      p.alpha = p.life / p.maxLife;
    }
  }

  render(ctx) {
    for (const p of this._particles) {
      if (p.alpha <= 0.01) continue;
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle   = p.color;

      if (p.type === 'spark') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'trail') {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (p.type === 'ring') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - p.alpha * 0.3), 0, Math.PI * 2);
        ctx.strokeStyle = p.color;
        ctx.lineWidth   = 1;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ── Emitters ──────────────────────────────────────────────

  emitHit(x, y, color = '#E34B55', count = 6) {
    this._burst(x, y, count, {
      type: 'spark', color,
      speedMin: 20, speedMax: 80,
      lifeMin: 200, lifeMax: 500,
      sizeMin: 1,   sizeMax: 2.5,
      gravity: 60, drag: 0.95,
    });
  }

  emitPickup(x, y) {
    this._burst(x, y, 8, {
      type: 'spark', color: '#F5C842',
      speedMin: 10, speedMax: 50,
      lifeMin: 300, lifeMax: 700,
      sizeMin: 1, sizeMax: 2,
      gravity: -20, drag: 0.97,
    });
  }

  emitDust(x, y) {
    this._burst(x, y, 3, {
      type: 'trail', color: 'rgba(100,120,140,0.6)',
      speedMin: 5, speedMax: 20,
      lifeMin: 150, lifeMax: 400,
      sizeMin: 1, sizeMax: 3,
      gravity: -5, drag: 0.93,
    });
  }

  /** Rock impact: chunks + a dust cloud */
  emitRubble(x, y) {
    this._burst(x, y, 9, {
      type: 'trail', color: 'rgba(122,108,92,0.9)',
      speedMin: 25, speedMax: 75,
      lifeMin: 250, lifeMax: 650,
      sizeMin: 1, sizeMax: 3,
      gravity: 60, drag: 0.9,
    });
    this._burst(x, y, 7, {
      type: 'trail', color: 'rgba(140,130,118,0.45)',
      speedMin: 6, speedMax: 26,
      lifeMin: 500, lifeMax: 1200,
      sizeMin: 2, sizeMax: 4,
      gravity: -6, drag: 0.95,
    });
  }

  /** Grit trickling from the ceiling */
  emitFallingGrit(x, y) {
    this._burst(x, y, 2, {
      type: 'trail', color: 'rgba(150,138,120,0.75)',
      speedMin: 2, speedMax: 8,
      lifeMin: 350, lifeMax: 700,
      sizeMin: 1, sizeMax: 1,
      gravity: 110, drag: 0.99,
    });
  }

  emitCrystal(x, y) {
    this._burst(x, y, 10, {
      type: 'spark', color: '#8A68C7',
      speedMin: 20, speedMax: 60,
      lifeMin: 400, lifeMax: 900,
      sizeMin: 1, sizeMax: 2.5,
      gravity: -15, drag: 0.96,
    });
    // Ring
    if (this._particles.length < MAX_PARTICLES) {
      this._particles.push({
        type: 'ring', x, y, vx: 0, vy: 0,
        color: '#8A68C7', size: 2,
        life: 600, maxLife: 600,
        alpha: 1, drag: 1, gravity: 0,
      });
    }
  }

  emitDeath(x, y) {
    this._burst(x, y, 16, {
      type: 'spark', color: '#E34B55',
      speedMin: 30, speedMax: 100,
      lifeMin: 300, lifeMax: 800,
      sizeMin: 1.5, sizeMax: 3,
      gravity: 30, drag: 0.94,
    });
  }

  emitStoneLand(x, y) {
    this._burst(x, y, 5, {
      type: 'trail', color: '#8B7355',
      speedMin: 10, speedMax: 40,
      lifeMin: 200, lifeMax: 500,
      sizeMin: 1, sizeMax: 2,
      gravity: 20, drag: 0.9,
    });
  }

  emitFootstep(x, y) {
    if (Math.random() > 0.4) return;
    this._particles.push({
      type: 'trail',
      x, y,
      vx: (Math.random() - 0.5) * 10,
      vy: -5,
      color: 'rgba(80,100,120,0.4)',
      size: 1.5,
      life: 200, maxLife: 200,
      alpha: 0.4, drag: 0.9, gravity: 0,
    });
  }

  // ── Private ──────────────────────────────────────────────

  _burst(x, y, count, opts) {
    const space = MAX_PARTICLES - this._particles.length;
    const n = Math.min(count, space);

    for (let i = 0; i < n; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = opts.speedMin + Math.random() * (opts.speedMax - opts.speedMin);
      const life  = opts.lifeMin  + Math.random() * (opts.lifeMax  - opts.lifeMin);
      const size  = opts.sizeMin  + Math.random() * (opts.sizeMax  - opts.sizeMin);

      this._particles.push({
        type:    opts.type || 'spark',
        x, y,
        vx:      Math.cos(angle) * speed,
        vy:      Math.sin(angle) * speed,
        color:   opts.color || '#fff',
        size,
        life, maxLife: life,
        alpha:   1,
        drag:    opts.drag    ?? 0.95,
        gravity: opts.gravity ?? 0,
      });
    }
  }
}
