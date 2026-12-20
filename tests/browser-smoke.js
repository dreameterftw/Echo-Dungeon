// ============================================================
// Browser smoke test: drives a real headless Chromium through the
// full loop (menu → class select → 5 floors → boss → victory, and
// a death run), failing on any console error.
//
// Usage:  python -m http.server 8080   (in repo root, separate terminal)
//         node tests/browser-smoke.js [browserPath] [outDir]
// ============================================================
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BROWSER = process.argv[2] ||
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const OUT  = process.argv[3] || 'tests/screenshots';
const URL_ = 'http://localhost:8080/?demo=1';
const PORT = 9333;
mkdirSync(OUT, { recursive: true });

const profile = mkdtempSync(join(tmpdir(), 'echo-smoke-'));
const browser = spawn(BROWSER, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--window-size=1440,810', '--autoplay-policy=no-user-gesture-required', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ws, msgId = 0;
const pending = new Map();
const errors = [];

async function connect() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = list.find(t => t.type === 'page');
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise(r => ws.addEventListener('open', r, { once: true }));
        ws.addEventListener('message', (ev) => {
          const m = JSON.parse(ev.data);
          if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
          if (m.method === 'Runtime.exceptionThrown') errors.push('EXCEPTION ' + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
          if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning' || m.params.type === 'warn'))
            errors.push(`console.${m.params.type}: ` + m.params.args.map(a => a.value ?? a.description).join(' '));
          if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push('LOG ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
        });
        return;
      }
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('Could not connect to browser');
}

function send(method, params = {}) {
  return new Promise((resolve) => {
    const id = ++msgId;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error('eval failed: ' + expr + '\n' + JSON.stringify(r.result.exceptionDetails.exception?.description));
  return r.result?.result?.value;
}

async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'));
}

const check = (cond, msg) => { if (!cond) { errors.push('ASSERT ' + msg); console.log('  ✗', msg); } else console.log('  ✓', msg); };

// Teleport helpers run inside the page
const HELPERS = `
window.__t = {
  g: () => window.__echo,
  tileOf(type) { const d = __echo.dungeon; return d.findTiles(type)[0]; },
  goTo(tx, ty) {
    const g = __echo, d = g.dungeon;
    // stand on a walkable neighbour tile
    const opts = [[0,1],[1,0],[-1,0],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];
    for (const [dx, dy] of opts) {
      if (d.isWalkable(tx+dx, ty+dy)) { g.player.x = (tx+dx)*16+8; g.player.y = (ty+dy)*16+8; return true; }
    }
    return false;
  },
  stand(tx, ty) { __echo.player.x = tx * 16 + 8; __echo.player.y = ty * 16 + 8; },
  peace() { for (const e of __echo.enemies) { e.alive = false; } },
  dismissCard() { const cs = __echo.ui.screens.cutscene; if (cs.visible) cs._finish(); const fc = __echo.ui.screens.floorCard; fc._shownAt = 0; fc._done(); },
};
true;`;

async function clearFloor(TILE, { wrongForgeFirst = false, shotName = null } = {}) {
  await evaluate(`__t.peace()`);
  const parts = await evaluate(`__echo.dungeon.findTiles(11).length`);
  let hasKey;
  if (parts) {
    for (let i = 0; i < parts; i++) {
      await evaluate(`(() => { const k = __echo.dungeon.findTiles(11)[0]; __t.stand(k.tx, k.ty); })()`);
      await sleep(120);
      await evaluate(`__echo.input.triggerAction('interact')`);
      await sleep(120);
    }
    hasKey = await evaluate(`__echo.keyParts.found === __echo.keyParts.total && __echo.dungeon.findTiles(11).length === 0`);
  } else {
    await evaluate(`(() => { const k = __t.tileOf(${TILE.KEY}); __t.stand(k.tx, k.ty); })()`);
    await sleep(120);
    await evaluate(`__echo.input.triggerAction('interact')`);
    await sleep(120);
    hasKey = await evaluate(`__echo.player.hasKey`);
  }
  const doors = await evaluate(`__echo.dungeon.findTiles(3).length`);
  if (doors) {
    await evaluate(`(() => { const d = __echo.dungeon.findTiles(3)[0]; __t.goTo(d.tx, d.ty); })()`);
    await sleep(120);
    await evaluate(`__echo.input.triggerAction('interact')`);
    await sleep(300);
    if (parts) {
      check(await evaluate(`!document.getElementById('keyForge').classList.contains('hidden') && __echo.gameState === 'PAUSED'`), `key forge opens with ${parts} fragments`);
      if (wrongForgeFirst) {
        for (let id = parts - 1; id >= 0; id--) await evaluate(`document.querySelector('#keyForge .forge-piece[data-piece="${id}"]').click()`);
        await sleep(200);
        if (shotName) await shot(shotName + '-wrong');
        const noiseBefore = await evaluate(`__echo.noiseSystem.totalNoise`);
        await evaluate(`[...document.querySelectorAll('#keyForge button')].find(b => b.textContent === 'Forge the key').click()`);
        await sleep(300);
        check(await evaluate(`__echo.gameState === 'PLAYING' && __echo._forgeFails === 1 && __echo.dungeon.findTiles(3).length > 0`), 'wrong fragment order fails and keeps the door shut');
        check(await evaluate(`__echo.noiseSystem.totalNoise`) > noiseBefore, 'wrong forge makes noise');
        await evaluate(`__echo.input.triggerAction('interact')`);
        await sleep(300);
      }
      for (let id = 0; id < parts; id++) await evaluate(`document.querySelector('#keyForge .forge-piece[data-piece="${id}"]').click()`);
      await sleep(200);
      if (shotName) await shot(shotName);
      await evaluate(`[...document.querySelectorAll('#keyForge button')].find(b => b.textContent === 'Forge the key').click()`);
      await sleep(300);
      check(await evaluate(`__echo.gameState === 'PLAYING'`), 'forge closes, back to playing');
    }
  }
  return { hasKey, doorsLeft: await evaluate(`__echo.dungeon.findTiles(3).length`), doorsBefore: doors };
}

const FLOOR_ZOOM = [1, 1.08, 1.16, 1.24, 1.3];

(async () => {
  const TILE = { DOOR: 3, EXIT: 4, KEY: 9, CRYSTAL: 7 };
  let gemFound = false;
  try {
    await connect();
    await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
    await send('Page.navigate', { url: URL_ });
    await sleep(2500);
    await evaluate(HELPERS);

    console.log('Menu');
    check(await evaluate(`__echo.gameState`) === 'MENU', 'starts in MENU');
    check(await evaluate(`!document.getElementById('mainMenu').classList.contains('hidden')`), 'main menu visible');
    await sleep(2500);
    await shot('01-menu');

    // Every menu button must open something
    for (const [label, screen] of [['How to Play', 'howTo'], ['Settings', 'settings'], ['Records', 'records'], ['Credits', 'credits']]) {
      await evaluate(`[...document.querySelectorAll('#mainMenu button')].find(b => b.textContent.startsWith('${label}')).click()`);
      await sleep(250);
      check(await evaluate(`__echo.ui.current`) === screen, `"${label}" opens ${screen}`);
      if (screen === 'howTo') await shot('02-howto');
      await evaluate(`[...document.querySelectorAll('#${screen} button')].find(b => /Back|Got it/.test(b.textContent)).click()`);
      await sleep(200);
      check(await evaluate(`__echo.ui.current`) === 'mainMenu', `back from ${screen}`);
    }

    console.log('Intro cutscene');
    await evaluate(`[...document.querySelectorAll('#mainMenu button')].find(b => b.textContent.startsWith('Play')).click()`);
    await sleep(1500);
    check(await evaluate(`!document.getElementById('cutscene').classList.contains('hidden')`), 'Play opens the story cutscene');
    await shot('02a-cutscene-cottage');
    // Advance to the "name" scene: finish + next for every line of scene 1
    const advanceScene = async () => {
      const start = await evaluate(`__echo.ui.screens.cutscene._scene`);
      for (let i = 0; i < 12 && await evaluate(`__echo.ui.screens.cutscene._scene`) === start; i++) {
        await evaluate(`document.getElementById('cutscene').click()`); await sleep(60);
      }
    };
    await advanceScene();
    await sleep(2600);
    check(await evaluate(`__echo.ui.screens.cutscene.sceneName`) === 'name', 'second scene shows the name');
    check(await evaluate(`getComputedStyle(document.querySelector('.cs-bigname')).opacity`) > 0.5, 'LENA is displayed');
    await shot('02b-cutscene-name');
    await advanceScene(); await sleep(1500); await shot('02c-cutscene-mine');
    await advanceScene(); await sleep(2400); await shot('02d-cutscene-collapse');
    await advanceScene(); await sleep(2000); await shot('02e-cutscene-dark');
    await evaluate(`document.querySelector('.cs-skip').click()`);
    await sleep(500);

    console.log('Class select');
    check(await evaluate(`!document.getElementById('classSelect').classList.contains('hidden')`), 'cutscene leads to class select');
    await shot('03-class-select');
    await evaluate(`document.querySelectorAll('.class-card')[1].click()`);  // scout
    await sleep(1200);
    check(await evaluate(`__echo.gameState`) === 'FLOOR_TRANSITION', 'floor card shown');
    await shot('04-floor-card');
    await evaluate(`__t.dismissCard()`);
    await sleep(300);
    check(await evaluate(`__echo.gameState`) === 'PLAYING', 'playing floor 1');

    console.log('Gameplay');
    await evaluate(`__echo.input.keys['d'] = true`); await sleep(700);
    await evaluate(`__echo.input.keys['d'] = false; __echo.input.keys['s'] = true`); await sleep(500);
    await evaluate(`__echo.input.keys['s'] = false`);
    const moved = await evaluate(`Math.hypot(__echo.player.x - __echo.dungeon.playerStart.x, __echo.player.y - __echo.dungeon.playerStart.y)`);
    check(moved > 10, `player moves (${moved.toFixed(1)}px)`);
    await shot('05-dark-start');
    await evaluate(`__echo.input.triggerAction('pulseNormal')`);
    await sleep(700);
    check(await evaluate(`__echo.noiseSystem.totalNoise > 0.5`), 'pulse makes noise');
    await shot('06-sonar-pulse');
    await evaluate(`__echo.input.triggerAction('pulseScream')`);
    await sleep(900);
    await shot('07-scream');
    const stonesBefore = await evaluate(`__echo.player.stonesRemaining`);
    await evaluate(`__echo.input.triggerAction('throwStone')`);
    await sleep(800);
    check(await evaluate(`__echo.player.stonesRemaining`) === stonesBefore - 1, 'stone thrown');
    // Limited charges: abilities and screams run out
    const charges = await evaluate(`(() => { const p = __echo.player, g = __echo; const out = [];
      for (let i = 0; i < 5; i++) { p._abilityCd = 0; out.push(p.useAbility(g.noiseSystem, g.sonarSystem, g.timeMs, null)); }
      return { last: out[out.length - 1], left: p.abilityCharges }; })()`);
    check(charges.last === 'empty' && charges.left === 0, `ability charges run out (${JSON.stringify(charges)})`);
    const screams = await evaluate(`(() => { const p = __echo.player, g = __echo; let r;
      for (let i = 0; i < 4; i++) { g.sonarSystem._cooldowns.scream = 0; r = p.emitPulse('scream', g.sonarSystem, g.timeMs); }
      return r; })()`);
    check(screams === 'hoarse', 'screams run out after 3');
    await sleep(300);
    // Wall collision: try walking into a wall for 2s, player must stay on walkable tiles
    await evaluate(`__echo.input.keys['a'] = true`); await sleep(2000); await evaluate(`__echo.input.keys['a'] = false`);
    check(await evaluate(`__echo.dungeon.isWalkable(Math.floor(__echo.player.x/16), Math.floor(__echo.player.y/16))`), 'player never inside a wall');

    // Enemy reacts to a stone landing near it
    const reacted = await evaluate(`(() => {
      const g = __echo, e = g.enemies.find(e => e.type === 'listener');
      g.noiseSystem.emitNoise(e.x + 20, e.y, 0.8, 'stone');
      for (let i = 0; i < 5; i++) e.update(16, g);
      return e.state;
    })()`);
    check(reacted === 'investigating', `listener investigates a stone (${reacted})`);
    // Whisper far away is NOT heard
    const ignored = await evaluate(`(() => {
      const g = __echo, e = g.enemies.find(e => e.type === 'listener');
      e.state = 'idle'; g.noiseSystem.reset();
      g.noiseSystem.emitNoise(e.x + 150, e.y, 0.25, 'pulse_whisper');
      for (let i = 0; i < 5; i++) e.update(16, g);
      return e.state;
    })()`);
    check(ignored !== 'investigating', `distant whisper not heard (${ignored})`);

    console.log('Pause');
    await evaluate(`__echo.input.triggerAction('pause')`); await sleep(300);
    check(await evaluate(`__echo.gameState`) === 'PAUSED', 'pause works');
    await shot('08-pause');
    await evaluate(`[...document.querySelectorAll('#pauseMenu button')].find(b => b.textContent === 'Resume').click()`); await sleep(200);
    check(await evaluate(`__echo.gameState`) === 'PLAYING', 'resume works');

    console.log('Progression');
    await sleep(400);
    await shot('09-hud');
    for (let f = 1; f <= 4; f++) {
      // Chest: opening it removes it and rewards the player
      const chest = await evaluate(`(() => { const c = __t.tileOf(6); if (!c) return null; __t.stand(c.tx, c.ty);
        return { stones: __echo.player.stonesRemaining, hp: __echo.player.health }; })()`);
      if (chest) {
        await sleep(120);
        await evaluate(`__echo.input.triggerAction('interact')`);
        await sleep(150);
        const after = await evaluate(`({ stones: __echo.player.stonesRemaining, hp: __echo.player.health, left: __echo.dungeon.findTiles(6).length })`);
        check(after.stones > chest.stones || after.hp > chest.hp, `floor ${f}: chest gives a reward`);
      }
      if (f === 3) {
        const lever = await evaluate(`(() => { const s = __t.tileOf(8); if (!s) return false; __t.stand(s.tx, s.ty); return true; })()`);
        check(lever, 'floor 3 has a lever');
        await sleep(120);
        await evaluate(`__echo.input.triggerAction('interact')`);
        await sleep(150);
        check(await evaluate(`__echo._wallsFrozenMs > 0 && __echo.tileMap.leverActive`), 'lever freezes the walls');
        await shot('12b-lever');
      }
      if (f === 4) {
        // Sprite showcase: bring one of each creature next to the player and reveal them
        await evaluate(`(() => { const g = __echo, p = g.player; let i = 0;
          for (const e of g.enemies) { const a = i++ * 1.3; const nx = p.x + Math.cos(a) * 34, ny = p.y + Math.sin(a) * 26;
            if (g.dungeon.isWalkable(Math.floor(nx/16), Math.floor(ny/16))) { e.x = nx; e.y = ny; }
            e.revealedUntil = g.timeMs + 99999; } })()`);
        await sleep(400);
        await shot('12c-creatures');
      }
      // Optional gem
      if (await evaluate(`__echo.dungeon.findTiles(12).length`)) {
        await evaluate(`(() => { const g = __echo.dungeon.findTiles(12)[0]; __t.stand(g.tx, g.ty); })()`);
        await sleep(150);
        await shot('12d-gem');
        await evaluate(`__echo.input.triggerAction('interact')`);
        await sleep(200);
        check(await evaluate(`__echo.hasGem && __echo.noiseSystem.playerNoiseMult > 1 && __echo.score.currentRun.gem`), `floor ${f}: gem taken, creatures hear further`);
        gemFound = true;
      }
      // Collapse timer runs out (floor 2)
      if (f === 1) {
        await evaluate(`(() => { const g = __echo; g.player.isInvincible = true; g.player._iframeTimer = 99999; g.collapse.elapsed = g.collapse.limitMs - 31000; })()`);
        await sleep(1500);
        check(await evaluate(`document.querySelector('.hud-timer').classList.contains('crit')`), 'timer turns red under 30s');
        await evaluate(`__echo.collapse.elapsed = __echo.collapse.limitMs - 300`);
        await sleep(3500);
        check(await evaluate(`__echo.collapse.collapsing && /COLLAPSING/.test(document.querySelector('.hud-timer').textContent)`), 'floor collapses when the timer runs out');
        check(await evaluate(`__echo.collapse.rocks.length > 0 || __echo.tileMap.props.size > 0`), 'rocks fall during the collapse');
        await shot('12e-collapse');
      }
      const r = await clearFloor(TILE, f === 3 ? { wrongForgeFirst: true, shotName: '11b-forge' } : {});
      check(r.hasKey, `floor ${f}: key (or all fragments) collected`);
      if (r.doorsBefore) check(r.doorsLeft < r.doorsBefore, `floor ${f}: door opened`);
      await evaluate(`(() => { const e = __t.tileOf(${TILE.EXIT}); __t.stand(e.tx, e.ty); })()`);
      await sleep(150);
      await evaluate(`__echo.input.triggerAction('interact')`);
      await sleep(400);
      check(await evaluate(`__echo.currentFloor`) === f + 1, `advanced to floor ${f + 1}`);
      if (f === 1 || f === 4) {
        check(await evaluate(`__echo.ui.current === 'cutscene' && __echo.ui.screens.cutscene.sceneName === 'memory'`), `memory flash after floor ${f}`);
        await sleep(f === 1 ? 2500 : 1800);
        await shot(`10m-memory-${f}`);
      }
      if (f === 2) { await evaluate(`__echo.ui.screens.cutscene._finish()`); await sleep(300); await shot('10-floor3-card'); }
      await evaluate(`__t.dismissCard()`);
      await sleep(600);
      check(Math.abs(await evaluate(`__echo.camera.zoom`) - FLOOR_ZOOM[f]) < 1e-6, `floor ${f + 1} zoom ${FLOOR_ZOOM[f]}`);
      if (f === 2) {
        await evaluate(`__echo.input.triggerAction('pulseScream')`); await sleep(900);
        await shot('11-floor3-play');
        check(await evaluate(`!!__echo.shifting && __echo.shifting.segments.length > 0`), 'floor 3 has shifting walls');
      }
      if (f === 3) {
        check(await evaluate(`__echo.deadZones.length > 0`), 'floor 4 has dead zones');
        await evaluate(`__echo.input.triggerAction('pulseNormal')`); await sleep(900);
        await shot('12-floor4-play');
      }
    }

    console.log('Boss');
    check(await evaluate(`!!__echo.boss`), 'boss exists on floor 5');
    await clearFloor(TILE);
    for (let round = 0; round < 3; round++) {
      const crystals = await evaluate(`__echo.crystals.length`);
      for (let c = 0; c < crystals; c++) {
        await evaluate(`(() => { const c = __echo.crystals[${c}]; __t.stand(c.tx, c.ty); __echo.player.isInvincible = true; __echo.player._iframeTimer = 99999; })()`);
        await sleep(120);
        await evaluate(`__echo.input.triggerAction('interact')`);
        await sleep(200);
        if (round === 0 && c === 1) { await sleep(1200); await shot('13-boss'); }
      }
      // Wait out the vulnerable phase
      await sleep(3300);
    }
    check(await evaluate(`__echo.boss.isDefeated`), 'boss defeated after 3 crystal rounds');
    check(await evaluate(`(() => { const g = __echo; g.boss.phase = 2; g._corruptMemory(g.player, 10); return true; })()`), 'memory corruption runs');
    check(gemFound, 'the gem appeared on one of floors 2-4');
    await sleep(4000);
    check(await evaluate(`__echo.gateRaised && __echo.gameState === 'PLAYING'`), 'boss defeat raises the last door (no auto-victory)');
    const openGate = async () => {
      await evaluate(`(() => { const r = __echo.dungeon.exitRoom; __t.stand(r.cx, r.cy); })()`);
      await sleep(150);
      await evaluate(`__echo.input.triggerAction('interact')`);
      await sleep(400);
    };
    await openGate();
    check(await evaluate(`!document.getElementById('nameGate').classList.contains('hidden')`), 'last door asks for a name');
    await evaluate(`(() => { const i = document.querySelector('.gate-input'); i.value = 'Mira'; })()`);
    await shot('13b-gate');
    await evaluate(`document.querySelector('.gate-form button[type=submit]').click()`);
    await sleep(400);
    check(await evaluate(`__echo._gateFails === 1 && __echo.gameState === 'PLAYING' && !__echo._gateOpened`), 'wrong name is rejected');
    await openGate();
    await evaluate(`(() => { const i = document.querySelector('.gate-input'); i.value = '  lena '; })()`);
    await evaluate(`document.querySelector('.gate-form button[type=submit]').click()`);
    await sleep(3500);
    check(await evaluate(`__echo.gameState`) === 'VICTORY', 'speaking her name wins');
    check(await evaluate(`/Gem/.test(document.getElementById('victoryScreen').textContent)`), 'victory lists the gem');
    await sleep(6500);
    await shot('14-victory');

    console.log('Death run');
    await evaluate(`[...document.querySelectorAll('#victoryScreen button')].find(b => b.textContent === 'Play again').click()`);
    await sleep(400);
    await evaluate(`__t.dismissCard()`);
    await sleep(300);
    await evaluate(`(() => { const p = __echo.player; for (let i = 0; i < 3; i++) { p._iframeTimer = 0; p.isInvincible = false; p.takeDamage(1); } })()`);
    await sleep(2200);
    check(await evaluate(`__echo.gameState`) === 'GAME_OVER', 'death leads to GAME_OVER');
    check(await evaluate(`!document.getElementById('deathScreen').classList.contains('hidden')`), 'death screen visible');
    await shot('15-death');
    await evaluate(`[...document.querySelectorAll('#deathScreen button')].find(b => b.textContent === 'Return home').click()`);
    await sleep(300);
    check(await evaluate(`__echo.gameState`) === 'MENU', 'return home works');
    check(await evaluate(`__echo.score.getLeaderboard().length`) >= 2, 'runs saved to local leaderboard');

    // New creature behaviour
    console.log('New creatures');
    await evaluate(`__echo.startRun('scout', { seed: 4242, floor: 3 })`);
    await sleep(200);
    await evaluate(`__t.dismissCard()`);
    await sleep(300);
    const kinds = await evaluate(`[...new Set(__echo.enemies.map(e => e.type))].sort().join(',')`);
    check(['mimic', 'skitter', 'warden'].every(k => kinds.includes(k)), `floor 4 spawns new types (${kinds})`);
    check(await evaluate(`__echo.enemies.filter(e => e.type === 'skitter').length`) === 3, 'skitterlings come in a pack of 3');
    const mimic = await evaluate(`(() => { const g = __echo, m = g.enemies.find(e => e.type === 'mimic');
      const was = m.disguised; g.player.x = m.x + 40; g.player.y = m.y; m.update(16, g); const stillHidden = m.disguised;
      g.player.x = m.x + 15; m.update(16, g); return { was, stillHidden, now: m.state }; })()`);
    check(mimic.was && mimic.stillHidden && mimic.now === 'hunting', `mimic waits disguised, then lunges (${JSON.stringify(mimic)})`);
    const warden = await evaluate(`(() => { const g = __echo, w = g.enemies.find(e => e.type === 'warden');
      g.player.x = w.x + 1; g.player.y = w.y; w._pulseTimer = 99999; w.state = 'idle';
      for (let i = 0; i < 30; i++) w.update(16, g);
      return w.state; })()`);
    check(warden === 'hunting', `warden's pulse detects the player (${warden})`);
    const skit = await evaluate(`(() => { const g = __echo, s = g.enemies.find(e => e.type === 'skitter');
      s.state = 'idle'; g.noiseSystem.reset(); g.noiseSystem.emitNoise(s.x + 20, s.y, 0.12, 'footstep'); s.update(16, g); return s.state; })()`);
    check(skit === 'investigating', `skitterling hears footsteps (${skit})`);
    await evaluate(`(() => { const g = __echo, p = g.player; let i = 0; p.isInvincible = true; p._iframeTimer = 1e9;
      for (const e of g.enemies) { if (e.type === 'mimic' || e.type === 'warden' || e.type === 'skitter') {
        const a = i++ * 0.9; e.x = p.x + Math.cos(a) * 40; e.y = p.y + Math.sin(a) * 30; e.revealedUntil = g.timeMs + 99999; } } })()`);
    await sleep(500);
    await shot('17-new-creatures');

    // Mobile layout
    console.log('Mobile');
    await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Page.navigate', { url: URL_ });
    await sleep(2500);
    await evaluate(HELPERS);
    await evaluate(`__echo.startRun('trickster', { seed: 99 })`);
    await sleep(300);
    await evaluate(`__t.dismissCard()`);
    await sleep(500);
    check(await evaluate(`!document.getElementById('mobileControls').classList.contains('hidden')`), 'mobile controls visible on touch device');
    await evaluate(`__echo.input.triggerAction('pulseNormal')`);
    await sleep(700);
    await shot('16-mobile');

    // FPS sample
    await send('Emulation.clearDeviceMetricsOverride');
    const fps = await evaluate(`new Promise(r => setTimeout(() => r(__echo.loop.fps), 1500))`);
    console.log('  fps (headless, approximate):', fps);
  } catch (e) {
    errors.push('DRIVER ' + e.message);
  } finally {
    console.log(errors.length ? `\n${errors.length} problem(s):\n` + errors.join('\n') : '\nNo console errors. Smoke test passed.');
    try { ws?.close(); } catch {}
    browser.kill();
    process.exit(errors.length ? 1 : 0);
  }
})();
