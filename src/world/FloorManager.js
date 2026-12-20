// ============================================================
// ECHO DUNGEON — FloorManager
// Floor index, seeds and generation from floor data
// ============================================================
import { DungeonGenerator } from './DungeonGenerator.js';
import { TileMap }          from './TileMap.js';
import { FLOORS }           from '../data/floors.js';

export class FloorManager {
  constructor(baseSeed = null) {
    this.baseSeed     = (baseSeed ?? (Date.now() & 0x7FFFFFFF)) >>> 0;
    this.currentFloor = 0;   // 0-indexed internally, display as 1-5
    this.maxFloors    = FLOORS.length;
    // The optional gem hides on one of floors 2-4, chosen by seed
    this.gemFloor     = 1 + (this.baseSeed % 3);
  }

  get floorNumber() { return this.currentFloor + 1; }
  get floorData()   { return FLOORS[this.currentFloor] || FLOORS[FLOORS.length - 1]; }

  /** Generate the current floor (same seed => same layout) */
  generateFloor(extra = {}) {
    const data = this.floorData;
    const seed = (this.baseSeed + this.currentFloor * 104729) >>> 0;
    const gen  = new DungeonGenerator(this.floorNumber, seed, {
      enemies:  data.enemies,
      crystals: data.crystals,
      notes:    data.notes ?? 2,
      chests:   data.chests ?? 1,
      switches: data.switches ?? 0,
      keyParts: data.keyParts ?? 0,
      gem:      extra.gem ?? (this.currentFloor === this.gemFloor),
    }).generate();
    const tileMap = new TileMap(gen, data.palette);
    return { dungeon: gen, tileMap };
  }

  setFloor(index) {
    this.currentFloor = Math.max(0, Math.min(this.maxFloors - 1, index));
  }

  nextFloor() {
    if (this.currentFloor < this.maxFloors - 1) {
      this.currentFloor++;
      return true;
    }
    return false;
  }

  isLastFloor() {
    return this.currentFloor >= this.maxFloors - 1;
  }

  reset() {
    this.currentFloor = 0;
  }
}
