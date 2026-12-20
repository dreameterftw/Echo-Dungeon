// ============================================================
// ECHO DUNGEON — DungeonGenerator
// Seeded room+corridor generation with guaranteed solvability
// ============================================================
import { CONFIG } from '../config.js';

export const TILE = {
  EMPTY:  0,
  FLOOR:  1,
  WALL:   2,
  DOOR:   3,
  EXIT:   4,
  ENTRY:  5,
  CHEST:  6,
  CRYSTAL: 7,
  SWITCH: 8,
  KEY:    9,
  WATER:  10,
  KEY_PART: 11,
  GEM:    12,
};

const TS = CONFIG.TILE_SIZE;

export class RNG {
  constructor(seed) {
    this.seed = (seed | 0) || 0x9E3779B9;
  }
  next() {
    this.seed = (this.seed ^ (this.seed << 13)) >>> 0;
    this.seed = (this.seed ^ (this.seed >> 17)) >>> 0;
    this.seed = (this.seed ^ (this.seed << 5))  >>> 0;
    return this.seed / 0x100000000;
  }
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

/** Is a tile passable for flood-fill / pathing purposes (doors handled separately) */
export function isPassableTile(t) {
  return t !== TILE.WALL && t !== TILE.DOOR && t !== TILE.EMPTY;
}

export class DungeonGenerator {
  /**
   * @param {number} floorNumber 1-based
   * @param {number} seed
   * @param {object} opts { enemies:{listener,stalker,screamer}, crystals, notes }
   */
  constructor(floorNumber = 1, seed = null, opts = {}) {
    this.floorNumber = floorNumber;
    this.seed = seed !== null ? (seed >>> 0) : ((Date.now() ^ (Math.random() * 0x7FFFFFFF)) >>> 0);
    this.opts = opts;
    this._rng = new RNG(this.seed);
  }

  /** Generate, retrying with derived seeds until the floor is provably solvable. */
  generate() {
    const baseSeed = this.seed;
    for (let attempt = 0; attempt < 25; attempt++) {
      this._rng = new RNG((baseSeed + attempt * 7919) >>> 0);
      this._build(true);
      if (this.validate()) return this;
    }
    // Last resort: no doors (exit still requires the key in game logic)
    this._rng = new RNG(baseSeed);
    this._build(false);
    return this;
  }

  getTile(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.mapW || ty >= this.mapH) return TILE.WALL;
    return this.tiles[ty][tx];
  }

  setTile(tx, ty, tile) {
    if (tx < 0 || ty < 0 || tx >= this.mapW || ty >= this.mapH) return;
    this.tiles[ty][tx] = tile;
  }

  isWalkable(tx, ty) {
    return isPassableTile(this.getTile(tx, ty));
  }

  /**
   * Flood fill from tile (sx,sy). Door tiles are marked as reached when touched
   * but only expanded through when doorsOpen is true.
   * Returns Uint8Array(mapW*mapH) with 1 = reached.
   */
  floodFill(sx, sy, doorsOpen = false) {
    const w = this.mapW, h = this.mapH;
    const seen = new Uint8Array(w * h);
    if (!this.isWalkable(sx, sy)) return seen;
    const queue = new Int32Array(w * h);
    let head = 0, tail = 0;
    queue[tail++] = sy * w + sx;
    seen[sy * w + sx] = 1;
    while (head < tail) {
      const i = queue[head++];
      const x = i % w, y = (i / w) | 0;
      const t = this.tiles[y][x];
      if (t === TILE.DOOR && !doorsOpen) continue;
      for (let d = 0; d < 4; d++) {
        const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0);
        const ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (seen[ni]) continue;
        const nt = this.tiles[ny][nx];
        if (nt === TILE.DOOR || isPassableTile(nt)) {
          seen[ni] = 1;
          queue[tail++] = ni;
        }
      }
    }
    return seen;
  }

  /** Find all tiles of a given type */
  findTiles(type) {
    const out = [];
    for (let y = 0; y < this.mapH; y++) {
      for (let x = 0; x < this.mapW; x++) {
        if (this.tiles[y][x] === type) out.push({ tx: x, ty: y });
      }
    }
    return out;
  }

  /**
   * Solvability check:
   *  - with doors closed, the key, every crystal and at least one door are reachable
   *  - with doors open, the exit is reachable
   */
  validate(fromTx = null, fromTy = null) {
    const sx = fromTx ?? Math.floor(this.playerStart.x / TS);
    const sy = fromTy ?? Math.floor(this.playerStart.y / TS);
    const w = this.mapW;
    const closed = this.floodFill(sx, sy, false);
    const open   = this.floodFill(sx, sy, true);

    for (const k of this.findTiles(TILE.KEY))     if (!closed[k.ty * w + k.tx]) return false;
    for (const k of this.findTiles(TILE.KEY_PART)) if (!closed[k.ty * w + k.tx]) return false;
    for (const g of this.findTiles(TILE.GEM))     if (!closed[g.ty * w + g.tx]) return false;
    for (const c of this.findTiles(TILE.CRYSTAL)) if (!closed[c.ty * w + c.tx]) return false;
    const doors = this.findTiles(TILE.DOOR);
    if (doors.length && !doors.some(d => closed[d.ty * w + d.tx])) return false;
    // extraTargets: game-defined goals that must stay reachable (e.g. the boss chamber)
    const exits = [...this.findTiles(TILE.EXIT), ...(this.extraTargets || [])];
    if (!exits.length || !exits.every(e => open[e.ty * w + e.tx])) return false;
    return true;
  }

  roomAt(tx, ty) {
    return this.rooms.find(r => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) || null;
  }

  // ── Build ───────────────────────────────────────────────

  _build(withDoors) {
    const cfg = CONFIG.DUNGEON;
    const f   = this.floorNumber;
    const minRooms = cfg.MIN_ROOMS + Math.floor(f * 0.5);
    const maxRooms = cfg.MAX_ROOMS + f;
    const targetRooms = this._rng.int(minRooms, maxRooms);

    this.mapW = Math.min(56 + f * 4, 96);
    this.mapH = Math.min(40 + f * 3, 72);

    this.tiles    = [];
    this.rooms    = [];
    this.entities = [];

    for (let y = 0; y < this.mapH; y++) {
      this.tiles[y] = new Uint8Array(this.mapW).fill(TILE.WALL);
    }

    let attempts = 0;
    while (this.rooms.length < targetRooms && attempts < targetRooms * 25) {
      attempts++;
      const rw = this._rng.int(cfg.MIN_ROOM_SIZE, cfg.MAX_ROOM_SIZE);
      const rh = this._rng.int(cfg.MIN_ROOM_SIZE, cfg.MAX_ROOM_SIZE);
      const rx = this._rng.int(2, this.mapW - rw - 3);
      const ry = this._rng.int(2, this.mapH - rh - 3);
      const room = { x: rx, y: ry, w: rw, h: rh,
        cx: rx + Math.floor(rw / 2), cy: ry + Math.floor(rh / 2) };
      if (!this._overlaps(room)) {
        this._carveRoom(rx, ry, rw, rh);
        this.rooms.push(room);
      }
    }

    if (this.rooms.length < 4) {
      // Fallback: a guaranteed simple row of rooms
      this.rooms = [];
      for (let y = 0; y < this.mapH; y++) this.tiles[y].fill(TILE.WALL);
      for (let i = 0; i < 4; i++) {
        const rx = 3 + i * 13, ry = 5 + (i % 2) * 10, rw = 8, rh = 7;
        this._carveRoom(rx, ry, rw, rh);
        this.rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: rx + 4, cy: ry + 3 });
      }
    }

    // Connect rooms in a shuffled chain + a couple of loops for alternate routes
    this._rng.shuffle(this.rooms);
    for (let i = 1; i < this.rooms.length; i++) {
      this._carveCorridor(this.rooms[i - 1], this.rooms[i]);
    }
    const loops = Math.min(2, Math.floor(this.rooms.length / 4));
    for (let i = 0; i < loops; i++) {
      const a = this._rng.int(0, this.rooms.length - 1);
      const b = this._rng.int(0, this.rooms.length - 1);
      if (Math.abs(a - b) > 1) this._carveCorridor(this.rooms[a], this.rooms[b]);
    }

    this._buildBorder();

    // ── Spawn / exit / key chosen by path distance ──
    const spawnRoom = this.rooms[0];
    this.spawnRoom = spawnRoom;
    this.tiles[spawnRoom.cy][spawnRoom.cx] = TILE.ENTRY;
    this.playerStart = { x: spawnRoom.cx * TS + TS / 2, y: spawnRoom.cy * TS + TS / 2 };

    const dist = this._distanceField(spawnRoom.cx, spawnRoom.cy);
    const roomDist = (r) => dist[r.cy * this.mapW + r.cx];
    const others = this.rooms.slice(1).filter(r => roomDist(r) >= 0);
    others.sort((a, b) => roomDist(b) - roomDist(a));
    const exitRoom = others[0] || this.rooms[this.rooms.length - 1];
    this.exitRoom = exitRoom;
    this.tiles[exitRoom.cy][exitRoom.cx] = TILE.EXIT;

    // Doors seal the exit room
    if (withDoors) this._sealRoom(exitRoom);

    // Key: room around 60% of the way to the exit, not spawn/exit
    const maxD = roomDist(exitRoom) || 1;
    const keyCandidates = others.filter(r => r !== exitRoom);
    keyCandidates.sort((a, b) =>
      Math.abs(roomDist(a) / maxD - 0.6) - Math.abs(roomDist(b) / maxD - 0.6));
    const keyRoom = keyCandidates[0] || spawnRoom;
    this.keyRoom = keyRoom;
    const parts = this.opts.keyParts || 0;
    this.keyParts = [];
    if (parts > 1) {
      // Fragments scattered across distinct rooms, spread along the route
      const pool = others.filter(r => r !== exitRoom);
      pool.sort((a, b) => roomDist(a) - roomDist(b));
      const used = new Set();
      for (let i = 0; i < parts; i++) {
        let r = null;
        if (pool.length) {
          // evenly spaced picks through the distance-sorted list
          let idx = Math.min(pool.length - 1, Math.floor(((i + 0.5) / parts) * pool.length));
          for (let k = 0; k < pool.length && used.has(pool[idx]); k++) idx = (idx + 1) % pool.length;
          r = pool[idx];
        }
        if (!r) r = spawnRoom;
        used.add(r);
        const p = this._placeInRoom(r, TILE.KEY_PART);
        this.keyParts.push(p);
      }
    } else {
      this._placeInRoom(keyRoom, TILE.KEY);
    }

    // Optional gem: tucked into a far room that is not the exit
    this.gemPos = null;
    if (this.opts.gem) {
      const gemRooms = others.filter(r => r !== exitRoom && r !== keyRoom);
      const r = gemRooms[Math.min(gemRooms.length - 1, this._rng.int(0, 2))] || keyRoom;
      this.gemPos = this._placeInRoom(r, TILE.GEM);
    }

    // Crystals
    const crystalCount = this.opts.crystals ?? (1 + Math.floor(f * 0.5));
    const crystalRooms = this.rooms.filter(r => r !== spawnRoom && r !== exitRoom);
    this._rng.shuffle(crystalRooms);
    for (let i = 0; i < crystalCount && crystalRooms.length; i++) {
      this._placeInRoom(crystalRooms[i % crystalRooms.length], TILE.CRYSTAL);
    }

    // Supply chests and wall-freeze levers (optional objectives)
    const extraRooms = this.rooms.filter(r => r !== spawnRoom && r !== exitRoom);
    this._rng.shuffle(extraRooms);
    let ei = 0;
    for (let i = 0; i < (this.opts.chests ?? 1) && extraRooms.length; i++) {
      this._placeInRoom(extraRooms[ei++ % extraRooms.length], TILE.CHEST);
    }
    for (let i = 0; i < (this.opts.switches ?? 0) && extraRooms.length; i++) {
      this._placeInRoom(extraRooms[ei++ % extraRooms.length], TILE.SWITCH);
    }

    // Story notes (entities, not tiles)
    const noteCount = this.opts.notes ?? 2;
    const noteRooms = this.rooms.filter(r => r !== spawnRoom);
    this._rng.shuffle(noteRooms);
    for (let i = 0; i < noteCount && noteRooms.length; i++) {
      const r = noteRooms[i % noteRooms.length];
      const p = this._freeSpotInRoom(r);
      this.entities.push({ type: 'note', storyIndex: i,
        x: p.tx * TS + TS / 2, y: p.ty * TS + TS / 2 });
    }

    this.enemySpawns = this._placeEnemies();
  }

  _carveRoom(x, y, w, h) {
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) {
        this.tiles[ty][tx] = TILE.FLOOR;
      }
    }
  }

  _overlaps(room) {
    const pad = 2;
    for (const r of this.rooms) {
      if (room.x < r.x + r.w + pad && room.x + room.w + pad > r.x &&
          room.y < r.y + r.h + pad && room.y + room.h + pad > r.y) {
        return true;
      }
    }
    return false;
  }

  _carveCorridor(a, b) {
    const cw = CONFIG.DUNGEON.CORRIDOR_W;
    if (this._rng.next() < 0.5) {
      this._carveH(a.cx, b.cx, a.cy, cw);
      this._carveV(a.cy, b.cy, b.cx, cw);
    } else {
      this._carveV(a.cy, b.cy, a.cx, cw);
      this._carveH(a.cx, b.cx, b.cy, cw);
    }
  }

  _carveH(x1, x2, y, w) {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    for (let x = minX; x <= maxX; x++) {
      for (let d = 0; d < w; d++) {
        const ty = y + d - Math.floor(w / 2);
        if (ty > 0 && ty < this.mapH - 1 && x > 0 && x < this.mapW - 1) {
          if (this.tiles[ty][x] === TILE.WALL) this.tiles[ty][x] = TILE.FLOOR;
        }
      }
    }
  }

  _carveV(y1, y2, x, w) {
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    for (let y = minY; y <= maxY; y++) {
      for (let d = 0; d < w; d++) {
        const tx = x + d - Math.floor(w / 2);
        if (y > 0 && y < this.mapH - 1 && tx > 0 && tx < this.mapW - 1) {
          if (this.tiles[y][tx] === TILE.WALL) this.tiles[y][tx] = TILE.FLOOR;
        }
      }
    }
  }

  _buildBorder() {
    for (let x = 0; x < this.mapW; x++) {
      this.tiles[0][x] = TILE.WALL;
      this.tiles[this.mapH - 1][x] = TILE.WALL;
    }
    for (let y = 0; y < this.mapH; y++) {
      this.tiles[y][0] = TILE.WALL;
      this.tiles[y][this.mapW - 1] = TILE.WALL;
    }
  }

  /** BFS step distance from a tile over passable tiles (-1 = unreachable) */
  _distanceField(sx, sy) {
    const w = this.mapW, h = this.mapH;
    const dist = new Int32Array(w * h).fill(-1);
    const queue = new Int32Array(w * h);
    let head = 0, tail = 0;
    dist[sy * w + sx] = 0;
    queue[tail++] = sy * w + sx;
    while (head < tail) {
      const i = queue[head++];
      const x = i % w, y = (i / w) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0);
        const ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (dist[ni] !== -1) continue;
        if (!isPassableTile(this.tiles[ny][nx])) continue;
        dist[ni] = dist[i] + 1;
        queue[tail++] = ni;
      }
    }
    return dist;
  }

  /** Turn every corridor tile touching the room's outer ring into a door */
  _sealRoom(room) {
    for (let x = room.x - 1; x <= room.x + room.w; x++) {
      for (let y = room.y - 1; y <= room.y + room.h; y++) {
        const onRing = x === room.x - 1 || x === room.x + room.w ||
                       y === room.y - 1 || y === room.y + room.h;
        if (!onRing) continue;
        if (x <= 0 || y <= 0 || x >= this.mapW - 1 || y >= this.mapH - 1) continue;
        if (this.tiles[y][x] === TILE.FLOOR) this.tiles[y][x] = TILE.DOOR;
      }
    }
  }

  _freeSpotInRoom(room) {
    for (let i = 0; i < 30; i++) {
      const tx = room.x + this._rng.int(1, room.w - 2);
      const ty = room.y + this._rng.int(1, room.h - 2);
      if (this.tiles[ty][tx] === TILE.FLOOR) return { tx, ty };
    }
    return { tx: room.cx, ty: room.cy };
  }

  _placeInRoom(room, tileType) {
    const p = this._freeSpotInRoom(room);
    this.tiles[p.ty][p.tx] = tileType;
    return p;
  }

  _placeEnemies() {
    const spawns = [];
    const f = this.floorNumber;
    const counts = this.opts.enemies || {
      listener: Math.min(1 + f, 4),
      stalker:  f >= 3 ? Math.min(f - 2, 2) : 0,
      screamer: f >= 4 ? 1 : 0,
    };

    // Never spawn in the player's room or rooms within a short walk
    const dist = this._distanceField(this.spawnRoom.cx, this.spawnRoom.cy);
    const rooms = this.rooms.filter(r => r !== this.spawnRoom &&
      dist[r.cy * this.mapW + r.cx] > 10);
    const pool = rooms.length ? rooms : this.rooms.slice(1);
    this._rng.shuffle(pool);

    let idx = 0;
    for (const [type, count] of Object.entries(counts)) {
      for (let i = 0; i < (count || 0); i++) {
        const r = pool[idx++ % pool.length];
        const packSize = type === 'skitter' ? 3 : 1;    // skitterlings: count = packs
        for (let k = 0; k < packSize; k++) {
          const p = this._freeSpotInRoom(r);
          spawns.push({ type, x: p.tx * TS + TS / 2, y: p.ty * TS + TS / 2 });
        }
      }
    }
    return spawns;
  }
}
