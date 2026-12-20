// ============================================================
// ECHO DUNGEON — CollapseSystem
// Every floor has a time limit. As it runs down the dungeon
// trembles and grit falls; when it hits zero the floor begins
// to collapse: rocks fall (shadow first, then impact), the
// screen shakes, walls shift faster. Impacts make noise that
// creatures hear — the collapse herds them toward you.
// ============================================================
import { CONFIG } from '../config.js';
import { TILE, isPassableTile } from '../world/DungeonGenerator.js';

const TS = CONFIG.TILE_SIZE;
export const ROCK_FALL_MS  = 900;
export const ROCK_HIT_DIST = 9;

export class CollapseSystem {
  /**
   * @param {number} limitSec seconds before the collapse starts
   * @param {object} hooks { onTremor(level), onCollapse(), onImpact(x,y,hitPlayer) }
   */
  constructor(limitSec, hooks = {}) {
    this.limitMs  = Math.max(10, limitSec || 240) * 1000;
    this.elapsed  = 0;
    this.hooks    = hooks;
    this.rocks    = [];       // { x, y, t, fall }
    this.collapsing = false;
    this.collapseMs = 0;
    this._warned  = new Set();
    this._rockTimer = 0;
    this._gritTimer = 0;
    this._tremorTimer = 20000;
  }

  get remainingMs() { return Math.max(0, this.limitMs - this.elapsed); }

  /** 0 = calm .. 1 = collapsing hard */
  get intensity() {
    if (this.collapsing) return Math.min(1, 0.6 + this.collapseMs / 90000);
    const rem = this.remainingMs;
    return rem > 60000 ? 0 : (1 - rem / 60000) * 0.5;
  }

  update(dt, game) {
    this.elapsed += dt;
    const rem = this.remainingMs;
    const p = game.player;

    // Warnings
    for (const mark of [60000, 30000]) {
      if (rem <= mark && !this._warned.has(mark)) {
        this._warned.add(mark);
        this.hooks.onTremor?.(mark === 60000 ? 1 : 2, rem);
      }
    }
    if (!this.collapsing && rem <= 0) {
      this.collapsing = true;
      this.hooks.onCollapse?.();
    }
    if (this.collapsing) this.collapseMs += dt;

    // Ambient tremors in the last two minutes
    if (rem < 120000 || this.collapsing) {
      this._tremorTimer -= dt;
      if (this._tremorTimer <= 0) {
        this._tremorTimer = this.collapsing ? 3500 + Math.random() * 2500 : 16000 + Math.random() * 10000;
        this.hooks.onTremor?.(0, rem);
      }
    }

    // Grit trickling from the ceiling near the player
    const inten = this.intensity;
    if (inten > 0) {
      this._gritTimer -= dt;
      if (this._gritTimer <= 0) {
        this._gritTimer = 520 - inten * 420;
        const a = Math.random() * Math.PI * 2, r = 10 + Math.random() * 90;
        game.particles.emitFallingGrit(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r - 12);
      }
    }

    // Falling rocks
    if (this.collapsing) {
      this._rockTimer -= dt;
      if (this._rockTimer <= 0) {
        this._rockTimer = Math.max(450, 1500 - this.collapseMs / 60);
        this._spawnRock(game);
        if (this.collapseMs > 30000 && Math.random() < 0.4) this._spawnRock(game);
      }
    }
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const r = this.rocks[i];
      r.t += dt;
      if (r.t >= r.fall) {
        this.rocks.splice(i, 1);
        const hit = p.alive && Math.hypot(p.x - r.x, p.y - r.y) <= ROCK_HIT_DIST;
        this.hooks.onImpact?.(r.x, r.y, hit);
      }
    }
  }

  _spawnRock(game) {
    const p = game.player, d = game.dungeon;
    for (let tries = 0; tries < 12; tries++) {
      let x, y;
      if (Math.random() < 0.4) {
        // Aimed where the player is standing (or about to be)
        x = p.x + (Math.random() - 0.5) * 10;
        y = p.y + (Math.random() - 0.5) * 10;
      } else {
        const a = Math.random() * Math.PI * 2, r = 16 + Math.random() * 110;
        x = p.x + Math.cos(a) * r;
        y = p.y + Math.sin(a) * r;
      }
      const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
      if (!isPassableTile(d.getTile(tx, ty)) || d.getTile(tx, ty) === TILE.EXIT) continue;
      this.rocks.push({ x, y, t: 0, fall: ROCK_FALL_MS * (0.9 + Math.random() * 0.3), size: 2 + Math.floor(Math.random() * 3) });
      return;
    }
  }

  /** Shadows on the ground (draw under entities) */
  renderShadows(ctx) {
    for (const r of this.rocks) {
      const k = r.t / r.fall;
      const rad = 2 + k * (r.size + 3);
      ctx.fillStyle = `rgba(0,0,0,${(0.2 + 0.45 * k).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, rad, rad * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      // Danger ring so the shadow reads even in darkness
      ctx.strokeStyle = `rgba(227,75,85,${(0.15 + 0.5 * k).toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, ROCK_HIT_DIST, ROCK_HIT_DIST * 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** Rocks in the air (draw above entities) */
  renderFalling(ctx) {
    for (const r of this.rocks) {
      const k = r.t / r.fall;
      if (k < 0.45) continue;
      const drop = (1 - (k - 0.45) / 0.55) * 70;
      const x = Math.round(r.x), y = Math.round(r.y - drop);
      const s = r.size;
      ctx.fillStyle = '#4A4038';
      ctx.fillRect(x - s, y - s, s * 2, s * 2);
      ctx.fillStyle = '#6E6152';
      ctx.fillRect(x - s, y - s, s * 2 - 1, 1);
      ctx.fillRect(x - s, y - s, 1, s * 2 - 1);
      ctx.fillStyle = 'rgba(150,138,120,0.35)';
      ctx.fillRect(x - 1, y - s - 4, 1, 3);
    }
  }
}
