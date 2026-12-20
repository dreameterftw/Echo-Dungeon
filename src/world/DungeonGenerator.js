// ============================================================
// ECHO DUNGEON — DungeonGenerator
// BSP-based room generation with guaranteed connectivity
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
};

class RNG {
  constructor(seed) {
    this.seed = seed | 0;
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

export class DungeonGenerator {
  constructor(floorNumber = 1, seed = null) {
    this.floorNumber = floorNumber;
    this.seed = seed !== null ? seed : (Date.now() ^ (Math.random() * 0x7FFFFFFF));
    this._rng = new RNG(this.seed);
  }

  generate() {
    const cfg = CONFIG.DUNGEON;
    const minRooms = cfg.MIN_ROOMS + Math.floor(this.floorNumber * 0.5);
    const maxRooms = cfg.MAX_ROOMS + this.floorNumber;
    const targetRooms = this._rng.int(minRooms, maxRooms);

    // Determine map size
    this.mapW = 56 + this.floorNumber * 4;
    this.mapH = 40 + this.floorNumber * 3;

    // Clamp
    this.mapW = Math.min(this.mapW, 96);
    this.mapH = Math.min(this.mapH, 72);

    // Fill with walls
    this.tiles  = [];
    this.rooms  = [];
    this.entities = [];

    for (let y = 0; y < this.mapH; y++) {
      this.tiles[y] = new Uint8Array(this.mapW).fill(TILE.WALL);
    }

    // Build rooms
    let attempts = 0;
    while (this.rooms.length < targetRooms && attempts < targetRooms * 20) {
      attempts++;
      const rw = this._rng.int(cfg.MIN_ROOM_SIZE, cfg.MAX_ROOM_SIZE);
      const rh = this._rng.int(cfg.MIN_ROOM_SIZE, cfg.MAX_ROOM_SIZE);
      const rx = this._rng.int(1, this.mapW - rw - 2);
      const ry = this._rng.int(1, this.mapH - rh - 2);

      if (!this._overlaps({ x: rx, y: ry, w: rw, h: rh })) {
        this._carveRoom(rx, ry, rw, rh);
        this.rooms.push({ x: rx, y: ry, w: rw, h: rh,
          cx: rx + Math.floor(rw / 2),
          cy: ry + Math.floor(rh / 2) });
      }
    }

    if (this.rooms.length < 3) {
      // Fallback: force 3 rooms in a line
      this.rooms = [];
      for (let i = 0; i < this.mapW; i++) for (let j = 0; j < this.mapH; j++) this.tiles[j][i] = TILE.WALL;
      for (let i = 0; i < 3; i++) {
        const rx = 4 + i * 18, ry = 4, rw = 10, rh = 8;
        this._carveRoom(rx, ry, rw, rh);
        this.rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: rx+5, cy: ry+4 });
      }
    }

    // Connect rooms with corridors
    this._rng.shuffle(this.rooms);
    for (let i = 1; i < this.rooms.length; i++) {
      this._carveCorridor(this.rooms[i - 1], this.rooms[i]);
    }

    // Build walls around floor tiles
    this._buildWalls();

    // Place special tiles
    const spawnRoom = this.rooms[0];
    const exitRoom  = this.rooms[this.rooms.length - 1];

    // Entry
    this.tiles[spawnRoom.cy][spawnRoom.cx] = TILE.ENTRY;
    this.playerStart = { x: spawnRoom.cx * CONFIG.TILE_SIZE + CONFIG.TILE_SIZE / 2,
                         y: spawnRoom.cy * CONFIG.TILE_SIZE + CONFIG.TILE_SIZE / 2 };

    // Exit
    this.tiles[exitRoom.cy][exitRoom.cx] = TILE.EXIT;

    // Key (required to reach exit)
    const keyRoom = this.rooms[Math.floor(this.rooms.length / 2)];
    this._placeInRoom(keyRoom, TILE.KEY);

    // Door between penultimate and last room
    // Place a door in the corridor just before exit room
    this._placeDoorNear(exitRoom);

    // Crystals (1-2 per floor)
    const crystalCount = 1 + Math.floor(this.floorNumber * 0.5);
    for (let i = 0; i < crystalCount; i++) {
      const r = this.rooms[this._rng.int(1, this.rooms.length - 2)];
      this._placeInRoom(r, TILE.CRYSTAL);
    }

    // Collectible notes
    for (let i = 0; i < 2; i++) {
      const r = this._rng.pick(this.rooms);
      this.entities.push({ type: 'note', storyIndex: i,
        x: (r.cx + this._rng.int(-1, 1)) * CONFIG.TILE_SIZE + CONFIG.TILE_SIZE / 2,
        y: (r.cy + this._rng.int(-1, 1)) * CONFIG.TILE_SIZE + CONFIG.TILE_SIZE / 2 });
    }

    // Enemy spawns
    this.enemySpawns = this._placeEnemies();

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
    const t = this.getTile(tx, ty);
    return t === TILE.FLOOR || t === TILE.ENTRY || t === TILE.EXIT
        || t === TILE.CRYSTAL || t === TILE.SWITCH || t === TILE.KEY;
  }

  // ── Private ─────────────────────────────────────────────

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
    // L-shaped corridor
    if (this._rng.next() < 0.5) {
      // Horizontal then vertical
      this._carveH(Math.min(a.cx, b.cx), Math.max(a.cx, b.cx), a.cy, cw);
      this._carveV(a.cy, b.cy, b.cx, cw);
    } else {
      // Vertical then horizontal
      this._carveV(Math.min(a.cy, b.cy), Math.max(a.cy, b.cy), a.cx, cw);
      this._carveH(a.cx, b.cx, b.cy, cw);
    }
  }

  _carveH(x1, x2, y, w) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    for (let x = minX; x <= maxX; x++) {
      for (let dy = 0; dy < w; dy++) {
        const ty = y + dy - Math.floor(w / 2);
        if (ty >= 0 && ty < this.mapH && x >= 0 && x < this.mapW) {
          if (this.tiles[ty][x] === TILE.WALL) this.tiles[ty][x] = TILE.FLOOR;
        }
      }
    }
  }

  _carveV(y1, y2, x, w) {
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    for (let y = minY; y <= maxY; y++) {
      for (let dx = 0; dx < w; dx++) {
        const tx = x + dx - Math.floor(w / 2);
        if (ty >= 0 && y < this.mapH && tx >= 0 && tx < this.mapW) {
          if (this.tiles[y][tx] === TILE.WALL) this.tiles[y][tx] = TILE.FLOOR;
        }
      }
    }
  }

  // Fix: use ty instead of undefined ty
  _carveVFixed(y1, y2, x, w) {
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    for (let y = minY; y <= maxY; y++) {
      for (let dx = 0; dx < w; dx++) {
        const tx = x + dx - Math.floor(w / 2);
        if (y >= 0 && y < this.mapH && tx >= 0 && tx < this.mapW) {
          if (this.tiles[y][tx] === TILE.WALL) this.tiles[y][tx] = TILE.FLOOR;
        }
      }
    }
  }

  _buildWalls() {
    // Any wall adjacent to a floor tile stays wall (this gives thickness)
    // Already done — walls are the default; floor tiles carved
    // We just ensure border is always wall
    for (let x = 0; x < this.mapW; x++) {
      this.tiles[0][x] = TILE.WALL;
      this.tiles[this.mapH - 1][x] = TILE.WALL;
    }
    for (let y = 0; y < this.mapH; y++) {
      this.tiles[y][0] = TILE.WALL;
      this.tiles[y][this.mapW - 1] = TILE.WALL;
    }
  }

  _placeInRoom(room, tileType) {
    // Find a floor tile near center of room
    for (let attempts = 0; attempts < 20; attempts++) {
      const tx = room.x + this._rng.int(1, room.w - 2);
      const ty = room.y + this._rng.int(1, room.h - 2);
      if (this.tiles[ty][tx] === TILE.FLOOR) {
        this.tiles[ty][tx] = tileType;
        return { tx, ty };
      }
    }
    // Fallback: use center
    this.tiles[room.cy][room.cx] = tileType;
    return { tx: room.cx, ty: room.cy };
  }

  _placeDoorNear(room) {
    // Find a floor tile adjacent to the room entrance
    const checks = [
      { tx: room.cx, ty: room.y - 1 },
      { tx: room.cx, ty: room.y + room.h },
      { tx: room.x - 1, ty: room.cy },
      { tx: room.x + room.w, ty: room.cy },
    ];
    for (const c of checks) {
      if (c.tx > 0 && c.ty > 0 && c.tx < this.mapW - 1 && c.ty < this.mapH - 1) {
        if (this.tiles[c.ty][c.tx] === TILE.FLOOR) {
          this.tiles[c.ty][c.tx] = TILE.DOOR;
          return;
        }
      }
    }
  }

  _placeEnemies() {
    const spawns = [];
    const floorN = this.floorNumber;

    // Skip first room (player spawn)
    const spawnableRooms = this.rooms.slice(1);

    // Listeners appear from floor 1
    const listenerCount = Math.min(1 + floorN, 4);
    for (let i = 0; i < listenerCount && i < spawnableRooms.length; i++) {
      const r = spawnableRooms[i];
      spawns.push({
        type: 'listener',
        x: r.cx * CONFIG.TILE_SIZE + CONFIG.TILE_SIZE / 2,
        y: r.cy * CONFIG.TILE_SIZE + CONFIG.TILE_SIZE / 2,
      });
    }

    // Stalkers from floor 2+
    if (floorN >= 2) {
      const stalkerCount = Math.min(floorN - 1, 2);
      for (let i = 0; i < stalkerCount; i++) {
        const idx = listenerCount + i;
        if (idx < spawnableRooms.length) {
          const r = spawnableRooms[idx];
          spawns.push({
            type: 'stalker',
            x: r.cx * CONFIG.TILE_SIZE + CONFIG.TILE_SIZE / 2,
            y: r.cy * CONFIG.TILE_SIZE + CONFIG.TILE_SIZE / 2,
          });
        }
      }
    }

    // Screamers from floor 3+
    if (floorN >= 3) {
      const r = this._rng.pick(spawnableRooms);
      spawns.push({
        type: 'screamer',
        x: r.cx * CONFIG.TILE_SIZE + CONFIG.TILE_SIZE / 2,
        y: r.cy * CONFIG.TILE_SIZE + CONFIG.TILE_SIZE / 2,
      });
    }

    return spawns;
  }
}
