// Headless logic tests (no DOM needed). Run: npm test
import { DungeonGenerator, TILE } from '../src/world/DungeonGenerator.js';
import { Collision } from '../src/world/Collision.js';
import { FLOORS } from '../src/data/floors.js';
import { getDailySeed } from '../src/data/dailySeed.js';
import { ShiftingWalls } from '../src/world/ShiftingWalls.js';
import { CollapseSystem } from '../src/systems/CollapseSystem.js';
import { EDGE_SHAPES } from '../src/ui/KeyForge.js';
import { STORY } from '../src/data/story.js';

let fails = 0;
const assert = (c, msg) => { if (!c) { fails++; console.error('FAIL:', msg); } };

// 1. Every generated floor is solvable and deterministic
let doorless = 0;
for (let f = 1; f <= FLOORS.length; f++) {
  for (let s = 1; s <= 200; s++) {
    const fd = FLOORS[f - 1];
    const gem = s % 3 === 0;
    const opts = { enemies: fd.enemies, crystals: fd.crystals, keyParts: fd.keyParts || 0, gem };
    const g = new DungeonGenerator(f, s * 7777, opts).generate();
    assert(g.validate(), `floor ${f} seed ${s} not solvable`);
    if ((fd.keyParts || 0) > 1) {
      assert(g.findTiles(TILE.KEY).length === 0, `floor ${f} seed ${s} has whole key on a fragment floor`);
      assert(g.findTiles(TILE.KEY_PART).length === fd.keyParts, `floor ${f} seed ${s} fragment count ${g.findTiles(TILE.KEY_PART).length}`);
    } else {
      assert(g.findTiles(TILE.KEY).length === 1, `floor ${f} seed ${s} key count`);
    }
    assert(g.findTiles(TILE.GEM).length === (gem ? 1 : 0), `floor ${f} seed ${s} gem count`);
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

// 4. Shifting walls (rooms + corridors) never make a floor unsolvable
{
  let segs = 0, corridor = 0, shifts = 0;
  for (let s = 1; s <= 40; s++) {
    const fd = FLOORS[2];
    const g = new DungeonGenerator(3, s * 31337, { enemies: fd.enemies, keyParts: fd.keyParts }).generate();
    const sw = new ShiftingWalls(g, { segments: 12, interval: 6000 });
    segs += sw.segments.length;
    corridor += sw.segments.filter(x => x.kind === 'corridor').length;
    const player = { x: g.playerStart.x, y: g.playerStart.y };
    let warned = false;
    for (let t = 0; t < 120; t++) {
      const res = sw.update(500, player, []);
      if (res?.type === 'warn') warned = true;
      if (res?.type === 'shift') { shifts++; assert(warned, 'shift without warning'); warned = false; }
      assert(g.validate(Math.floor(player.x / 16), Math.floor(player.y / 16)), `shift broke floor seed ${s}`);
    }
  }
  assert(segs / 40 >= 8, `too few shifting segments (${(segs / 40).toFixed(1)})`);
  assert(corridor > 0, 'no corridor segments');
  assert(shifts > 100, `walls barely shift (${shifts})`);
  console.log(`shifting: avg ${(segs / 40).toFixed(1)} segments, ${corridor} corridor plugs, ${shifts} shifts, all solvable`);
}

// 5. Collapse timer: warnings, collapse, rocks fall and can hit
{
  const events = [];
  const g = new DungeonGenerator(1, 99).generate();
  const player = { x: g.playerStart.x, y: g.playerStart.y, alive: true };
  const game = { player, dungeon: g, particles: { emitFallingGrit() {} } };
  const c = new CollapseSystem(70, {
    onTremor: (l) => events.push('tremor' + l),
    onCollapse: () => events.push('collapse'),
    onImpact: (x, y, hit) => events.push(hit ? 'hit' : 'impact'),
  });
  for (let t = 0; t < 70000 + 60000; t += 50) c.update(50, game);
  assert(events.includes('tremor1') && events.includes('tremor2'), 'collapse warnings');
  assert(events.indexOf('collapse') > events.indexOf('tremor2'), 'collapse after warnings');
  assert(events.filter(e => e === 'impact' || e === 'hit').length > 20, 'rocks fall');
  assert(events.includes('hit'), 'a rock can hit a player who stands still');
  assert(c.remainingMs === 0 && c.collapsing, 'collapse state');
}

// 6. Story + puzzle data
assert(STORY.wife === 'Lena' && STORY.hero === 'Elias Marrow', 'names');
assert(STORY.cutscene.some(sc => sc.lines.join(' ').includes('LENA')), 'cutscene shows her name');
{
  const profiles = Object.values(EDGE_SHAPES).map(p => p.join(','));
  assert(new Set(profiles).size === profiles.length, 'forge edge shapes are distinct');
  assert(profiles.length >= Math.max(...FLOORS.map(f => f.keyParts || 0)) - 1, 'enough edge shapes');
}
assert(STORY.memories.length === FLOORS.length - 1 && STORY.memories.every(m => m.lines.length), 'a memory flash after every floor but the last');
for (const f of FLOORS) assert(f.timeLimit > 0 && f.zoom >= 1, `floor ${f.id} has time limit + zoom`);
assert(FLOORS.every((f, i) => i === 0 || f.zoom >= FLOORS[i - 1].zoom), 'zoom increases with depth');

console.log(fails ? `${fails} FAILURES` : 'ALL TESTS PASSED');
process.exit(fails ? 1 : 0);
