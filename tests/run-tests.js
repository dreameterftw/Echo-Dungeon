// Headless logic tests (no DOM needed). Run: npm test
import { DungeonGenerator, TILE } from '../src/world/DungeonGenerator.js';
import { Collision } from '../src/world/Collision.js';
import { FLOORS } from '../src/data/floors.js';
import { getDailySeed } from '../src/data/dailySeed.js';

let fails = 0;
const assert = (c, msg) => { if (!c) { fails++; console.error('FAIL:', msg); } };

// 1. Every generated floor is solvable and deterministic
let doorless = 0;
for (let f = 1; f <= FLOORS.length; f++) {
  for (let s = 1; s <= 200; s++) {
    const opts = { enemies: FLOORS[f - 1].enemies, crystals: FLOORS[f - 1].crystals };
    const g = new DungeonGenerator(f, s * 7777, opts).generate();
    assert(g.validate(), `floor ${f} seed ${s} not solvable`);
    assert(g.findTiles(TILE.KEY).length === 1, `floor ${f} seed ${s} key count`);
    assert(g.findTiles(TILE.EXIT).length === 1, `floor ${f} seed ${s} exit count`);
    if (!g.findTiles(TILE.DOOR).length) doorless++;
    const ps = g.playerStart;
    assert(g.isWalkable(Math.floor(ps.x / 16), Math.floor(ps.y / 16)), 'spawn walkable');
    for (const e of g.enemySpawns) assert(g.isWalkable(Math.floor(e.x / 16), Math.floor(e.y / 16)), `enemy spawn walkable f${f} s${s}`);
  }
}
const a = new DungeonGenerator(2, 42).generate(), b = new DungeonGenerator(2, 42).generate();
assert(a.tiles.every((row, y) => row.every((t, x) => t === b.tiles[y][x])), 'determinism');
console.log(`generator: 1000 floors checked, ${doorless} fell back to doorless`);

// 2. Pathfinding finds a route from spawn to key
{
  const g = new DungeonGenerator(1, 1234).generate();
  const c = new Collision(g);
  const k = g.findTiles(TILE.KEY)[0];
  const p = c.findPath(g.playerStart.x, g.playerStart.y, k.tx * 16 + 8, k.ty * 16 + 8, 99999);
  assert(p && p.length > 0, 'path to key');
}

// 3. Daily seed stable per date
assert(getDailySeed(new Date(2026, 0, 1)) === getDailySeed(new Date(2026, 0, 1)), 'daily stable');
assert(getDailySeed(new Date(2026, 0, 1)) !== getDailySeed(new Date(2026, 0, 2)), 'daily differs');

console.log(fails ? `${fails} FAILURES` : 'ALL TESTS PASSED');
process.exit(fails ? 1 : 0);
