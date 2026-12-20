// ============================================================
// ECHO DUNGEON — FloorManager
// Manages floor generation, transitions, story
// ============================================================
import { DungeonGenerator } from './DungeonGenerator.js';
import { TileMap }          from './TileMap.js';
import { FLOORS }           from '../data/floors.js';

export class FloorManager {
  constructor(baseSeed = null) {
    this.baseSeed    = baseSeed || Date.now();
    this.currentFloor = 0;   // 0-indexed internally, display as 1-5
    this.maxFloors    = FLOORS.length;
  }

  get floorNumber() { return this.currentFloor + 1; }
  get floorData()   { return FLOORS[this.currentFloor] || FLOORS[FLOORS.length - 1]; }

  /** Generate the current floor */
  generateFloor(camera) {
    const seed = this.baseSeed + this.currentFloor * 97;
    const gen  = new DungeonGenerator(this.floorNumber, seed).generate();
    const tileMap = new TileMap(gen);
    return { dungeon: gen, tileMap };
  }

  nextFloor() {
    if (this.currentFloor < this.maxFloors - 1) {
      this.currentFloor++;
      return true;
    }
    return false;  // already on last floor
  }

  isLastFloor() {
    return this.currentFloor >= this.maxFloors - 1;
  }

  reset() {
    this.currentFloor = 0;
  }
}
