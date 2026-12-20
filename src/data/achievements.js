// ============================================================
// ECHO DUNGEON — Achievements
// check(run) receives the finished run summary
// ============================================================

export const ACHIEVEMENTS = [
  { id: 'FLOOR1',  name: 'First Steps',          desc: 'Clear Floor 1.',                          check: r => r.floors >= 1 },
  { id: 'FLOOR3',  name: 'Deeper',               desc: 'Clear Floor 3.',                          check: r => r.floors >= 3 },
  { id: 'VICTORY', name: 'The Resonance Silenced', desc: 'Finish the game.',                      check: r => r.won },
  { id: 'SILENT',  name: 'Dead Silent',          desc: 'Clear a floor generating under 5 noise.', check: r => r.floors >= 1 && r.quietestFloor !== null && r.quietestFloor < 5 },
  { id: 'GHOST',   name: 'Ghost',                desc: 'Avoid 10 enemies in one run.',            check: r => r.enemiesAvoided >= 10 },
  { id: 'LORE',    name: 'Lore Keeper',          desc: 'Collect 5 notes in one run.',             check: r => r.collectibles >= 5 },
  { id: 'SCREAM',  name: 'Inside Voice? Never.',  desc: 'Scream 20 times in one run.',            check: r => (r.screams || 0) >= 20 },
  { id: 'GEM',     name: 'Greedy Miner',         desc: 'Escape while carrying the gem.',          check: r => r.won && !!r.gem },
  { id: 'PACIFIST',name: 'Untouched',            desc: 'Win without taking damage.',              check: r => r.won && (r.damageTaken || 0) === 0 },
];
