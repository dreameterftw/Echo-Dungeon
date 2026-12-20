// ============================================================
// ECHO DUNGEON — TileMap
// Procedural pixel-art tile rendering with three visibility states.
// The map keeps a MEMORY of what each tile looked like when last
// seen. Remembered tiles are drawn from memory, so if the dungeon
// shifts, the player's mental map is wrong until they look again.
// ============================================================
import { CONFIG } from '../config.js';
import { TILE }   from './DungeonGenerator.js';

const TS = CONFIG.TILE_SIZE;
const UNSEEN = 255;

export const VIS = {
  UNKNOWN:    0,
  REMEMBERED: 1,
  VISIBLE:    2,
};

const DEFAULT_PALETTE = {
  floor:  '#121A24', floorDark: '#0D131B', floorLight: '#18222E',
  wallTop: '#1E2B3A', wallFace: '#172231', wallFaceDark: '#0F1824', wallEdge: '#2C3E52',
  accent: '#36D9F5',
};

// ── Helpers ────────────────────────────────────────────────
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

function isFloorLike(t) {
  return t === TILE.FLOOR || t === TILE.ENTRY || t === TILE.EXIT || t === TILE.KEY ||
         t === TILE.CRYSTAL || t === TILE.SWITCH || t === TILE.CHEST || t === TILE.WATER ||
         t === TILE.KEY_PART || t === TILE.GEM;
}

/** Build a 16px tile atlas: [floor0..3, wallFace, wallTop, door, entry] */
function buildAtlas(p) {
  const c = document.createElement('canvas');
  c.width = TS * 8; c.height = TS;
  const g = c.getContext('2d');
  let seed = 1337;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // Floors: flagstones with speckle
  for (let v = 0; v < 4; v++) {
    const ox = v * TS;
    g.fillStyle = p.floor;
    g.fillRect(ox, 0, TS, TS);
    // Stone slabs
    const split = 5 + Math.floor(rnd() * 6);
    g.fillStyle = p.floorDark;
    if (v % 2 === 0) {
      g.fillRect(ox, split, TS, 1);
      g.fillRect(ox + (v === 0 ? 9 : 4), 0, 1, split);
      g.fillRect(ox + (v === 0 ? 3 : 11), split + 1, 1, TS - split - 1);
    } else {
      g.fillRect(ox + split, 0, 1, TS);
      g.fillRect(ox, 7 + v, split, 1);
    }
    g.fillRect(ox, TS - 1, TS, 1);
    g.fillRect(ox + TS - 1, 0, 1, TS);
    // Speckles
    for (let i = 0; i < 10; i++) {
      g.fillStyle = rnd() < 0.5 ? p.floorLight : p.floorDark;
      g.fillRect(ox + Math.floor(rnd() * TS), Math.floor(rnd() * TS), 1, 1);
    }
    // Occasional crack / pebble
    if (v === 3) {
      g.fillStyle = p.floorDark;
      g.fillRect(ox + 4, 4, 1, 1); g.fillRect(ox + 5, 5, 1, 1);
      g.fillRect(ox + 6, 5, 1, 1); g.fillRect(ox + 7, 6, 1, 1);
      g.fillStyle = p.floorLight;
      g.fillRect(ox + 11, 11, 2, 1);
    }
  }

  // Wall face: bricks
  {
    const ox = 4 * TS;
    g.fillStyle = p.wallFace;
    g.fillRect(ox, 0, TS, TS);
    g.fillStyle = p.wallFaceDark;
    for (let row = 0; row < 4; row++) {
      const y = row * 4 + 3;
      g.fillRect(ox, y, TS, 1);
      const off = row % 2 ? 4 : 0;
      for (let x = off; x < TS; x += 8) g.fillRect(ox + x, row * 4, 1, 3);
    }
    g.fillStyle = shade(p.wallFace, 14);
    for (let row = 0; row < 4; row++) {
      const off = row % 2 ? 5 : 1;
      for (let x = off; x < TS; x += 8) g.fillRect(ox + x, row * 4, 3, 1);
    }
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(ox, TS - 2, TS, 2);
  }

  // Wall top cap
  {
    const ox = 5 * TS;
    g.fillStyle = p.wallTop;
    g.fillRect(ox, 0, TS, TS);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = rnd() < 0.5 ? shade(p.wallTop, 8) : shade(p.wallTop, -8);
      g.fillRect(ox + Math.floor(rnd() * TS), Math.floor(rnd() * TS), 2, 1);
    }
  }

  // Door
  {
    const ox = 6 * TS;
    g.fillStyle = '#24170C'; g.fillRect(ox, 0, TS, TS);
    g.fillStyle = '#5A3A1C'; g.fillRect(ox + 2, 1, TS - 4, TS - 2);
    g.fillStyle = '#6E4823';
    g.fillRect(ox + 3, 1, 3, TS - 2); g.fillRect(ox + 7, 1, 3, TS - 2); g.fillRect(ox + 11, 1, 2, TS - 2);
    g.fillStyle = '#3B2510';
    g.fillRect(ox + 2, 4, TS - 4, 1); g.fillRect(ox + 2, 11, TS - 4, 1);
    g.fillStyle = '#8A8F99';
    g.fillRect(ox + 2, 4, 2, 1); g.fillRect(ox + 2, 11, 2, 1);
    g.fillStyle = '#F5C842';
    g.fillRect(ox + 11, 7, 2, 2);
  }

  // Entry plate
  {
    const ox = 7 * TS;
    g.fillStyle = p.floor; g.fillRect(ox, 0, TS, TS);
    g.fillStyle = shade(p.floor, 10); g.fillRect(ox + 2, 2, TS - 4, TS - 4);
    g.fillStyle = p.floorDark; g.fillRect(ox + 4, 4, TS - 8, TS - 8);
    g.fillStyle = 'rgba(54,217,245,0.35)';
    g.fillRect(ox + 7, 3, 2, 1); g.fillRect(ox + 7, TS - 4, 2, 1);
    g.fillRect(ox + 3, 7, 1, 2); g.fillRect(ox + TS - 4, 7, 1, 2);
  }
  return c;
}

export class TileMap {
  constructor(dungeon, palette = null) {
    this.dungeon = dungeon;
    this.w       = dungeon.mapW;
    this.h       = dungeon.mapH;

    this.mem = new Uint8Array(this.w * this.h).fill(UNSEEN);
    this.vis = [];  // legacy view for VIS consumers
    for (let y = 0; y < this.h; y++) this.vis[y] = new Uint8Array(this.w);

    this.palette  = { ...DEFAULT_PALETTE, ...(palette || {}) };
    this.atlas    = buildAtlas(this.palette);
    this.sonarRGB = '54,217,245';
    this._animTime = 0;
    this.leverActive = false;
    this.props = this._scatterProps();
    this._getReal = (x, y) => this.dungeon.getTile(x, y);
    this._getMem  = (x, y) => this._memTile(x, y);
  }

  update(dt) {
    this._animTime += dt;
  }

  /** Decorative props on room floors: bones, rubble, shards, lost gear */
  _scatterProps() {
    const props = new Map();
    const d = this.dungeon;
    for (const r of d.rooms || []) {
      for (let ty = r.y + 1; ty < r.y + r.h - 1; ty++) {
        for (let tx = r.x + 1; tx < r.x + r.w - 1; tx++) {
          if (d.tiles[ty][tx] !== TILE.FLOOR) continue;
          const hsh = hash2(tx * 7 + (d.seed & 255), ty * 13);
          if ((hsh % 100) < 6) props.set(ty * this.w + tx, (hsh >>> 8) % 7);
        }
      }
    }
    return props;
  }

  /** Record the current real tile as the remembered state */
  remember(tx, ty) {
    this.mem[ty * this.w + tx] = this.dungeon.tiles[ty][tx];
    if (this.vis[ty][tx] < VIS.REMEMBERED) this.vis[ty][tx] = VIS.REMEMBERED;
  }

  getVis(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return VIS.UNKNOWN;
    return this.vis[ty][tx];
  }

  setVis(tx, ty, v) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return;
    this.vis[ty][tx] = v;
  }

  isKnown(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return false;
    return this.mem[ty * this.w + tx] !== UNSEEN;
  }

  _memTile(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return TILE.WALL;
    const m = this.mem[ty * this.w + tx];
    return m === UNSEEN ? TILE.WALL : m;
  }

  render(ctx, camera, fog) {
    const camX = Math.floor(camera.x);
    const camY = Math.floor(camera.y);
    const viewW = camera.viewW || CONFIG.INTERNAL_WIDTH;
    const viewH = camera.viewH || CONFIG.INTERNAL_HEIGHT;
    const x0 = Math.max(0, Math.floor(camX / TS) - 1);
    const y0 = Math.max(0, Math.floor(camY / TS) - 1);
    const x1 = Math.min(this.w - 1, x0 + Math.ceil(viewW / TS) + 2);
    const y1 = Math.min(this.h - 1, y0 + Math.ceil(viewH / TS) + 2);
    const tiles = this.dungeon.tiles;
    const rgb = this.sonarRGB;

    // Pass 1: tiles at full strength (darkness comes from the lightmap)
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const i = ty * this.w + tx;
        if (this.mem[i] === UNSEEN) continue;
        const lit  = fog.lightLevel(i) > 0.02;
        const get  = lit ? this._getReal : this._getMem;
        const tile = lit ? tiles[ty][tx] : this.mem[i];
        this._drawTile(ctx, tile, tx, ty, tx * TS, ty * TS, get);
      }
    }

    // Pass 2: smooth lightmap — one pixel per tile, bilinear-scaled x16
    this._renderLightmap(ctx, fog, x0, y0, x1, y1);

    // Pass 3: glows that sit on top of the darkness
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const i = ty * this.w + tx;
        if (this.mem[i] === UNSEEN) continue;
        const s = fog.sonarLevel(i);
        if (s <= 0 || fog.lantern[i] >= 0.5) continue;
        const lit  = fog.lightLevel(i) > 0.02;
        const get  = lit ? this._getReal : this._getMem;
        const tile = lit ? tiles[ty][tx] : this.mem[i];
        const px = tx * TS, py = ty * TS;
        if (tile === TILE.WALL) {
          const a = (0.25 + 0.6 * s).toFixed(2);
          ctx.fillStyle = `rgba(${rgb},${a})`;
          if (isFloorLike(get(tx, ty + 1)) || get(tx, ty + 1) === TILE.DOOR) ctx.fillRect(px, py + TS - 1, TS, 1);
          if (isFloorLike(get(tx, ty - 1)) || get(tx, ty - 1) === TILE.DOOR) ctx.fillRect(px, py, TS, 1);
          if (isFloorLike(get(tx + 1, ty)) || get(tx + 1, ty) === TILE.DOOR) ctx.fillRect(px + TS - 1, py, 1, TS);
          if (isFloorLike(get(tx - 1, ty)) || get(tx - 1, ty) === TILE.DOOR) ctx.fillRect(px, py, 1, TS);
        } else {
          ctx.fillStyle = `rgba(${rgb},${(0.035 * s).toFixed(3)})`;
          ctx.fillRect(px, py, TS, TS);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Darkness per tile, drawn as a tiny image scaled up with smoothing */
  _renderLightmap(ctx, fog, x0, y0, x1, y1) {
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (w <= 0 || h <= 0) return;
    if (!this._lm || this._lm.width !== w || this._lm.height !== h) {
      this._lm = document.createElement('canvas');
      this._lm.width = w; this._lm.height = h;
      this._lmCtx = this._lm.getContext('2d');
      this._lmData = this._lmCtx.createImageData(w, h);
      this._lw = document.createElement('canvas');
      this._lw.width = w; this._lw.height = h;
      this._lwCtx = this._lw.getContext('2d');
      this._lwData = this._lwCtx.createImageData(w, h);
    }
    const d = this._lmData.data;
    const wd = this._lwData.data;
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const i = ty * this.w + tx;
        const o = ((ty - y0) * w + (tx - x0)) * 4;
        let dark;
        if (this.mem[i] === UNSEEN) dark = 1;
        else {
          // The lantern is the brightest light there is; sonar is a cold half-light
          const lan = Math.min(1, (fog.lantern[i] || 0) * 2);
          const light = Math.max(lan, fog.sonarLevel(i) * 0.6);
          dark = light > 0.02 ? 0.62 * (1 - light) : 0.76;
        }
        d[o]     = 9;
        d[o + 1] = 11;
        d[o + 2] = 18;
        d[o + 3] = Math.round(dark * 255);
        // Warm additive lantern light
        const l = this.mem[i] === UNSEEN ? 0 : (fog.lantern[i] || 0);
        wd[o] = 255; wd[o + 1] = 186; wd[o + 2] = 110;
        wd[o + 3] = Math.round(Math.min(1, l * 1.3) * 0.16 * 255);
      }
    }
    this._lmCtx.putImageData(this._lmData, 0, 0);
    this._lwCtx.putImageData(this._lwData, 0, 0);
    const prev = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this._lm, 0, 0, w, h, x0 * TS, y0 * TS, w * TS, h * TS);
    const op = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(this._lw, 0, 0, w, h, x0 * TS, y0 * TS, w * TS, h * TS);
    ctx.globalCompositeOperation = op;
    ctx.imageSmoothingEnabled = prev;
  }

  _drawTile(ctx, tile, tx, ty, px, py, get) {
    const A = this.atlas;
    if (tile === TILE.WALL) {
      // Skip solid rock not adjacent to anything walkable
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const t = get(tx + dx, ty + dy);
          if (t !== TILE.WALL) { near = true; break; }
        }
      }
      if (!near) return;
      const below = get(tx, ty + 1);
      const faceSrc = (below !== TILE.WALL) ? 4 : 5;
      ctx.drawImage(A, faceSrc * TS, 0, TS, TS, px, py, TS, TS);
      if (faceSrc === 5) {
        ctx.fillStyle = this.palette.wallEdge;
        if (get(tx, ty - 1) !== TILE.WALL) ctx.fillRect(px, py, TS, 1);
        if (get(tx - 1, ty) !== TILE.WALL) ctx.fillRect(px, py, 1, TS);
        if (get(tx + 1, ty) !== TILE.WALL) ctx.fillRect(px + TS - 1, py, 1, TS);
      } else {
        ctx.fillStyle = this.palette.wallEdge;
        ctx.fillRect(px, py, TS, 1);
      }
      return;
    }
    if (tile === TILE.DOOR) {
      ctx.drawImage(A, 6 * TS, 0, TS, TS, px, py, TS, TS);
      return;
    }

    // Floor-like base
    if (tile === TILE.ENTRY) {
      ctx.drawImage(A, 7 * TS, 0, TS, TS, px, py, TS, TS);
    } else {
      ctx.drawImage(A, (hash2(tx, ty) & 3) * TS, 0, TS, TS, px, py, TS, TS);
    }
    // Contact shadow below walls
    if (get(tx, ty - 1) === TILE.WALL) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(px, py, TS, 3);
    }

    if (tile === TILE.FLOOR) {
      const prop = this.props.get(ty * this.w + tx);
      if (prop !== undefined) this._renderProp(ctx, prop, px, py);
    }

    switch (tile) {
      case TILE.CHEST:   this._renderChest(ctx, px, py); break;
      case TILE.SWITCH:  this._renderLever(ctx, px, py); break;
      case TILE.EXIT:    this._renderExit(ctx, px, py); break;
      case TILE.KEY:     this._renderKey(ctx, px + TS / 2, py + TS / 2); break;
      case TILE.CRYSTAL: this._renderCrystal(ctx, px + TS / 2, py + TS / 2); break;
      case TILE.KEY_PART: this._renderKeyPart(ctx, px + TS / 2, py + TS / 2, tx, ty); break;
      case TILE.GEM:     this._renderGem(ctx, px + TS / 2, py + TS / 2); break;
    }
  }

  _renderProp(ctx, type, px, py) {
    const f = (c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(px + x, py + y, w, h); };
    switch (type) {
      case 0: // bones
        f('#8C8676', 4, 9, 7, 1); f('#8C8676', 3, 8, 1, 3); f('#8C8676', 11, 8, 1, 3);
        f('#6E695C', 7, 5, 1, 4); break;
      case 1: // rubble
        f('#2B3440', 3, 10, 3, 2); f('#36414F', 4, 9, 2, 1); f('#2B3440', 9, 6, 2, 2);
        f('#232A33', 11, 11, 2, 1); break;
      case 2: // broken crystal shards
        f('#5B3F92', 5, 9, 2, 3); f('#8A68C7', 6, 8, 1, 2); f('#5B3F92', 10, 10, 3, 1);
        f('#B9A2EE', 11, 9, 1, 1); break;
      case 3: // skull
        f('#9E978A', 6, 7, 4, 3); f('#9E978A', 7, 10, 2, 1); f('#1A1A1A', 6, 8, 1, 1); f('#1A1A1A', 9, 8, 1, 1); break;
      case 4: // abandoned pack
        f('#4A3A22', 5, 7, 6, 5); f('#5E4A2C', 5, 7, 6, 1); f('#2E2414', 7, 9, 2, 1); f('#8A8F99', 10, 8, 1, 1); break;
      case 5: { // candle stub (flickers)
        f('#C9C2A8', 7, 9, 2, 3);
        const fl = (Math.floor(this._animTime / 120 + px) % 3);
        f(fl ? '#F5C842' : '#FF8A3D', 7, 7 + (fl === 2 ? 1 : 0), 2, 2 - (fl === 2 ? 1 : 0));
        f('rgba(255,190,90,0.12)', 4, 4, 8, 8); break;
      }
      case 6: // dead radio
        f('#20262E', 4, 8, 8, 4); f('#3A4450', 5, 9, 3, 2); f('#8A8F99', 9, 9, 2, 1); f('#5A6470', 10, 5, 1, 3); break;
    }
  }

  _renderLever(ctx, px, py) {
    const on = this.leverActive;
    ctx.fillStyle = '#2A2F38'; ctx.fillRect(px + 4, py + 10, 8, 3);
    ctx.fillStyle = '#4A525E'; ctx.fillRect(px + 4, py + 10, 8, 1);
    ctx.fillStyle = '#8A8F99';
    if (on) { ctx.fillRect(px + 9, py + 5, 1, 5); ctx.fillRect(px + 10, py + 4, 1, 1); }
    else    { ctx.fillRect(px + 6, py + 5, 1, 5); ctx.fillRect(px + 5, py + 4, 1, 1); }
    ctx.fillStyle = on ? '#36D9F5' : '#E34B55';
    ctx.fillRect(px + (on ? 10 : 5), py + 3, 2, 2);
    ctx.fillStyle = on ? 'rgba(54,217,245,0.15)' : 'rgba(227,75,85,0.12)';
    ctx.fillRect(px + 2, py + 1, 12, 13);
  }

  _renderChest(ctx, px, py) {
    const g = 0.12 + 0.08 * Math.sin(this._animTime / 300);
    ctx.fillStyle = `rgba(245,200,66,${g.toFixed(2)})`; ctx.fillRect(px, py + 2, TS, TS - 2);
    ctx.fillStyle = '#05070B'; ctx.fillRect(px + 2, py + 13, 12, 1);
    ctx.fillStyle = '#4A2F14'; ctx.fillRect(px + 2, py + 6, 12, 7);
    ctx.fillStyle = '#6E4823'; ctx.fillRect(px + 2, py + 4, 12, 4);
    ctx.fillStyle = '#8B6530'; ctx.fillRect(px + 3, py + 4, 10, 1);
    ctx.fillStyle = '#2B1A0A'; ctx.fillRect(px + 2, py + 8, 12, 1);
    ctx.fillStyle = '#8A8F99'; ctx.fillRect(px + 2, py + 4, 1, 9); ctx.fillRect(px + 13, py + 4, 1, 9);
    ctx.fillStyle = '#F5C842'; ctx.fillRect(px + 7, py + 7, 2, 3);
  }

  _renderExit(ctx, px, py) {
    if (this.gateMode) { this._renderGate(ctx, px, py); return; }
    const t = this._animTime / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    // Stairwell
    ctx.fillStyle = '#05070B';
    ctx.fillRect(px + 2, py + 2, TS - 4, TS - 4);
    ctx.fillStyle = '#1B2633';
    ctx.fillRect(px + 3, py + 3, TS - 6, 2);
    ctx.fillStyle = '#141D28';
    ctx.fillRect(px + 4, py + 6, TS - 8, 2);
    ctx.fillStyle = '#0D141C';
    ctx.fillRect(px + 5, py + 9, TS - 10, 2);
    ctx.strokeStyle = `rgba(54,217,245,${(0.35 + pulse * 0.4).toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 1.5, py + 1.5, TS - 3, TS - 3);
  }

  _renderKey(ctx, cx, cy) {
    const bob = Math.round(Math.sin(this._animTime / 250));
    cy += bob;
    ctx.fillStyle = 'rgba(245,200,66,0.18)';
    ctx.fillRect(cx - 6, cy - 5, 12, 10);
    ctx.fillStyle = '#F5C842';
    ctx.fillRect(cx - 5, cy - 2, 4, 4);
    ctx.fillStyle = '#05070B';
    ctx.fillRect(cx - 4, cy - 1, 2, 2);
    ctx.fillStyle = '#F5C842';
    ctx.fillRect(cx - 1, cy - 1, 6, 2);
    ctx.fillRect(cx + 2, cy + 1, 1, 2);
    ctx.fillRect(cx + 4, cy + 1, 1, 2);
    ctx.fillStyle = '#FFF2B0';
    ctx.fillRect(cx - 5, cy - 2, 1, 1);
  }

  /** A broken shard of key: jagged ends, gold, faint hum */
  _renderKeyPart(ctx, cx, cy, tx, ty) {
    const bob = Math.round(Math.sin(this._animTime / 230 + tx));
    cy += bob;
    const g = 0.14 + 0.08 * Math.sin(this._animTime / 180 + ty);
    ctx.fillStyle = `rgba(245,200,66,${g.toFixed(2)})`;
    ctx.fillRect(cx - 6, cy - 5, 12, 10);
    ctx.fillStyle = '#B8862B'; ctx.fillRect(cx - 4, cy - 1, 8, 3);
    ctx.fillStyle = '#F5C842'; ctx.fillRect(cx - 4, cy - 1, 8, 2);
    // jagged broken ends
    ctx.fillStyle = '#F5C842';
    ctx.fillRect(cx - 5, cy - 2, 1, 1); ctx.fillRect(cx - 5, cy + 1, 1, 1);
    ctx.fillRect(cx + 4, cy - 2, 1, 2); ctx.fillRect(cx + 5, cy, 1, 1);
    ctx.fillStyle = '#FFF2B0'; ctx.fillRect(cx - 3, cy - 1, 3, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(cx - 4, cy + 3, 8, 1);
  }

  /** The optional gem — ruby or emerald, sparkling */
  _renderGem(ctx, cx, cy) {
    const ruby = this.gemKind !== 'emerald';
    const [dark, mid, light] = ruby ? ['#7A0E22', '#D2233F', '#FF8FA0'] : ['#0B5C3A', '#1FB86E', '#9CFFCB'];
    const t = this._animTime;
    const glow = 0.18 + 0.1 * Math.sin(t / 260);
    ctx.fillStyle = ruby ? `rgba(230,40,70,${glow.toFixed(2)})` : `rgba(40,220,130,${glow.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();
    // faceted diamond shape
    ctx.fillStyle = dark;
    ctx.fillRect(cx - 4, cy - 1, 8, 2); ctx.fillRect(cx - 3, cy + 1, 6, 1);
    ctx.fillRect(cx - 2, cy + 2, 4, 1); ctx.fillRect(cx - 1, cy + 3, 2, 1);
    ctx.fillStyle = mid;
    ctx.fillRect(cx - 3, cy - 3, 6, 2); ctx.fillRect(cx - 4, cy - 1, 4, 2); ctx.fillRect(cx - 2, cy + 1, 3, 1);
    ctx.fillStyle = light;
    ctx.fillRect(cx - 2, cy - 3, 2, 1); ctx.fillRect(cx - 3, cy - 1, 1, 1);
    // sparkle
    const sp = Math.floor(t / 140) % 12;
    if (sp < 3) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx + 2, cy - 5, 1, 3); ctx.fillRect(cx + 1, cy - 4, 3, 1);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(cx - 3, cy + 5, 6, 1);
  }

  /** The last door: a carved stone mouth that waits for a name */
  _renderGate(ctx, px, py) {
    const t = this._animTime / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2);
    ctx.fillStyle = '#2A2230'; ctx.fillRect(px, py, TS, TS);
    ctx.fillStyle = '#3B3044'; ctx.fillRect(px + 1, py + 1, TS - 2, 2);
    ctx.fillStyle = '#05070B'; ctx.fillRect(px + 4, py + 5, 8, 9);
    ctx.fillRect(px + 5, py + 4, 6, 1);
    ctx.fillStyle = `rgba(245,200,66,${(0.4 + pulse * 0.5).toFixed(2)})`;
    ctx.fillRect(px + 7, py + 8, 2, 2);
    ctx.strokeStyle = `rgba(245,200,66,${(0.3 + pulse * 0.4).toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1);
  }

  _renderCrystal(ctx, cx, cy) {
    const t     = this._animTime / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.5);
    ctx.fillStyle = `rgba(138,104,199,${(0.15 + pulse * 0.15).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5B3F92';
    ctx.fillRect(cx - 3, cy - 2, 6, 7);
    ctx.fillStyle = '#8A68C7';
    ctx.fillRect(cx - 2, cy - 5, 4, 9);
    ctx.fillRect(cx - 4, cy + 1, 2, 3);
    ctx.fillRect(cx + 2, cy, 2, 4);
    ctx.fillStyle = `rgba(220,205,255,${(0.6 + pulse * 0.4).toFixed(2)})`;
    ctx.fillRect(cx - 1, cy - 4, 1, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(cx - 4, cy + 4, 8, 1);
  }
}
