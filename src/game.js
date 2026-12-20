// ============================================================
// ECHO DUNGEON — Game
// Owns every system and implements the shared Game interface:
//   player, dungeon, enemies, camera, currentFloor, gameState,
//   audio, score  (+ collision, noiseSystem, sonarSystem, story, timeMs)
// ============================================================
import { CONFIG }                   from './config.js';
import { StateManager, GAME_STATE } from './core/StateManager.js';
import { InputManager }             from './core/InputManager.js';
import { Camera }                   from './core/Camera.js';
import { AudioManager }             from './core/AudioManager.js';
import { GameLoop }                 from './core/GameLoop.js';
import { DungeonGenerator, TILE }   from './world/DungeonGenerator.js';
import { TileMap }                  from './world/TileMap.js';
import { FogOfWar }                 from './world/FogOfWar.js';
import { FloorManager }             from './world/FloorManager.js';
import { Collision }                from './world/Collision.js';
import { ShiftingWalls }            from './world/ShiftingWalls.js';
import { Player }                   from './entities/Player.js';
import { Listener }                 from './entities/Listener.js';
import { Stalker }                  from './entities/Stalker.js';
import { Screamer }                 from './entities/Screamer.js';
import { Boss }                     from './entities/Boss.js';
import { Mimic }                    from './entities/Mimic.js';
import { Skitterling }              from './entities/Skitterling.js';
import { Warden }                   from './entities/Warden.js';
import { Stone }                    from './entities/Stone.js';
import { ENEMY_STATE }              from './entities/Enemy.js';
import { SonarSystem, PULSE_PALETTES } from './systems/SonarSystem.js';
import { NoiseSystem }              from './systems/NoiseSystem.js';
import { LightingSystem }           from './systems/LightingSystem.js';
import { ParticleSystem }           from './systems/ParticleSystem.js';
import { StorySystem }              from './systems/StorySystem.js';
import { ScoreSystem }              from './systems/ScoreSystem.js';
import { CollapseSystem }           from './systems/CollapseSystem.js';
import { EDGE_SHAPES }              from './ui/KeyForge.js';
import { FLOORS }                   from './data/floors.js';
import { STORY }                    from './data/story.js';
import { getDailySeed, todayKey }   from './data/dailySeed.js';
import { UIManager }                from './ui/UIManager.js';

const TS = CONFIG.TILE_SIZE;
const W  = CONFIG.INTERNAL_WIDTH;
const H  = CONFIG.INTERNAL_HEIGHT;
const MENU_STATES = new Set([GAME_STATE.MENU, GAME_STATE.CLASS_SELECT, GAME_STATE.LOADING]);

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx    = canvas.getContext('2d', { alpha: false });

    this.state       = new StateManager();
    this.input       = new InputManager(canvas);
    this.audio       = new AudioManager();
    this.score       = new ScoreSystem();
    this.camera      = new Camera();
    this.particles   = new ParticleSystem();
    this.story       = new StorySystem(this.audio);
    this.noiseSystem = new NoiseSystem();
    this.floors      = new FloorManager();
    this.demoMode    = CONFIG.DEMO_MODE || /[?&]demo=1\b/.test(location.search);
    this.isTouchDevice = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

    // World (populated by _loadFloor)
    this._dungeon  = null;
    this.tileMap   = null;
    this.fog       = null;
    this.collision = null;
    this.sonarSystem = null;
    this.lighting  = null;
    this.player    = null;
    this.enemies   = [];
    this.stones    = [];
    this.notes     = [];
    this.crystals  = [];
    this.boss      = null;

    this.hasGem     = false;
    this.gemKind    = 'ruby';
    this.keyParts   = { total: 0, found: 0 };
    this.collapse   = null;
    this.timeMs     = 0;   // game time, advances only while playing
    this.runTimeMs  = 0;
    this.dangerLevel = 0;
    this.objectiveText = '';
    this.promptText    = '';

    this.ui   = new UIManager(document.getElementById('app'), this);
    this.loop = new GameLoop((dt) => this.update(dt), () => this.render());
    this._mobileControls = document.getElementById('mobileControls');

    this._initMenuScene();
    this.applySettings();

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state.is(GAME_STATE.PLAYING)) this.pause();
      if (!document.hidden) this.audio.resume();
    });
  }

  // ── Contract getters ─────────────────────────────────────
  get dungeon()      { return this._dungeon; }
  get currentFloor() { return this.floors.floorNumber; }
  get gameState()    { return this.state.current; }

  start() {
    this.toMenu();
    this.loop.start();
  }

  // ── Settings ─────────────────────────────────────────────
  applySettings() {
    const s = this.score.settings;
    this.camera.shakeEnabled = s.shakeEnabled;
    const pal = PULSE_PALETTES[s.pulseColorMode] || PULSE_PALETTES.default;
    for (const sonar of [this.sonarSystem, this.menu?.sonar]) {
      if (!sonar) continue;
      sonar.setPalette(s.pulseColorMode);
      sonar.reducedEffects = s.reducedEffects;
    }
    for (const tm of [this.tileMap, this.menu?.tm]) if (tm) tm.sonarRGB = pal.whisper;
    if (this.lighting) this.lighting.reducedEffects = s.reducedEffects;
    document.body.classList.toggle('reduced-effects', !!s.reducedEffects);
  }

  // ── Screen flow ──────────────────────────────────────────
  toMenu() {
    this.state.transition(GAME_STATE.MENU);
    this.ui.hud.hide();
    this._setMobileControls(false);
    this.ui.show('mainMenu');
  }

  /** Play: intro story first, then class select */
  openStory(opts) {
    this.state.transition(GAME_STATE.MENU);
    this.ui.show('cutscene', { onDone: () => this.openClassSelect(opts) });
  }

  openClassSelect(opts) {
    this.state.transition(GAME_STATE.CLASS_SELECT);
    this.ui.show('classSelect', opts);
  }

  /**
   * Start a new run.
   * opts: { daily, seed, floor (0-index), demo }
   */
  startRun(selectedClass, opts = {}) {
    this.selectedClass = selectedClass;
    this._runOpts = { ...opts };
    const daily = opts.daily ? todayKey() : null;
    const seed  = opts.seed ?? (daily ? getDailySeed() : (Math.random() * 0x7FFFFFFF) >>> 0);
    this.floors = new FloorManager(seed);
    if (opts.floor) this.floors.setFloor(opts.floor);
    this.score.startRun(selectedClass, { seed, daily });
    this.runTimeMs = 0;
    this._carry = null;
    this.hasGem = false;
    this.gemKind = (seed >>> 3) & 1 ? 'emerald' : 'ruby';
    this._comedy = { screamTimes: [], pulseTimes: [], sleptWall: false, nicePing: false, fakeScare: false };
    this._showFloorCard();
  }

  restartRun() {
    this.startRun(this.selectedClass || 'scout', this._runOpts || {});
  }

  restartFloor() {
    this._carry = this._floorSnapshot ? { ...this._floorSnapshot } : null;
    this.hasGem = !!this._carry?.hasGem;
    this.score.setGem(this.hasGem ? this.gemKind : null);
    this._loadFloor();
    this._beginFloor();
  }

  pause() {
    if (!this.state.is(GAME_STATE.PLAYING)) return;
    this.state.transition(GAME_STATE.PAUSED);
    this.input.reset();
    this._setMobileControls(false);
    this.ui.show('pauseMenu');
  }

  resume() {
    if (!this.state.is(GAME_STATE.PAUSED)) return;
    this.ui.hideAll();
    this.input.reset();
    this.state.transition(GAME_STATE.PLAYING);
    this._setMobileControls(true);
    this.audio.resume();
  }

  /** Modal puzzle screens freeze the game (state PAUSED) */
  _openOverlay(name, data) {
    this.state.transition(GAME_STATE.PAUSED);
    this.input.reset();
    this._setMobileControls(false);
    this.ui.show(name, data);
  }

  _closeOverlay() {
    this.ui.hideAll();
    this.input.reset();
    if (this.state.is(GAME_STATE.PAUSED)) this.state.transition(GAME_STATE.PLAYING);
    this._setMobileControls(true);
    this.audio.resume();
  }

  _setMobileControls(on) {
    this._mobileControls?.classList.toggle('hidden', !(on && this.isTouchDevice));
    document.body.classList.toggle('touch-ui', this.isTouchDevice);
  }

  /** Between floors: a flash of Lena that the dungeon is already eating */
  _showMemory(memory, onDone) {
    this.state.transition(GAME_STATE.FLOOR_TRANSITION);
    this.ui.hud.hide();
    this._setMobileControls(false);
    this.input.reset();
    this.ui.show('cutscene', { scenes: [memory], onDone });
  }

  _showFloorCard() {
    this.state.transition(GAME_STATE.FLOOR_TRANSITION);
    this.ui.hud.hide();
    this._setMobileControls(false);
    this._loadFloor();
    this.ui.show('floorCard', {
      floorIndex: this.floors.currentFloor,
      data: this.floors.floorData,
      onDone: () => this._beginFloor(),
    });
  }

  _beginFloor() {
    this.ui.hideAll();
    this.input.reset();
    this.state.transition(GAME_STATE.PLAYING);
    this.ui.hud.show();
    this._setMobileControls(true);
    this.audio.resume();
    const fi = this.floors.currentFloor;
    this._later(2200, () => this.story.showTransmission(STORY.floors[fi].transmission));
    if (this._features.tutorial) this._tutorialStart();
  }

  // ── Floor setup ──────────────────────────────────────────
  _loadFloor() {
    const data = this.floors.floorData;
    const features = { ...data.features };
    if (this._runOpts?.demo && this.floors.currentFloor === 0) features.shiftingWalls = true;
    this._features = features;

    const gemHere = !this.hasGem && this.floors.currentFloor === this.floors.gemFloor;
    const { dungeon, tileMap } = this.floors.generateFloor({ gem: gemHere });
    tileMap.gemKind = this.gemKind;
    this.camera.setZoom(data.zoom || 1);
    this._dungeon  = dungeon;
    this.tileMap   = tileMap;
    this.fog       = new FogOfWar(tileMap);
    this.collision = new Collision(dungeon);
    this.noiseSystem.reset();
    this.sonarSystem = new SonarSystem(this.noiseSystem, this.fog, this.audio);
    this.sonarSystem.onPulse = (p) => this._onPlayerPulse(p);
    this.lighting  = new LightingSystem(this.fog);
    this.lighting.radiusMult = data.lanternMult || 1;
    this.particles = new ParticleSystem();
    this.story     = new StorySystem(this.audio);
    this.timeMs    = 0;
    this.floorTimeMs = 0;
    this._timers   = [];

    // Player (health/stones carry between floors)
    const start = dungeon.playerStart;
    this.player = new Player(start.x, start.y, this.selectedClass);
    if (this._carry) {
      this.player.health = Math.min(this.player.maxHealth, this._carry.health);
      this.player.stonesRemaining = this._carry.stones + 1;   // one stone found on the stairs
      this.hasGem = !!this._carry.hasGem;
    }
    this._floorSnapshot = { health: this.player.health, stones: this.player.stonesRemaining, hasGem: this.hasGem };
    this.noiseSystem.playerNoiseMult = this.hasGem ? 1.5 : 1;
    this._gemHumT = 4000;
    this._lastHealth = this.player.health;

    // Enemies
    this.enemies = dungeon.enemySpawns.map(s => this._makeEnemy(s.type, s.x, s.y));
    this.stones = [];
    this.notes  = dungeon.entities.filter(e => e.type === 'note').map(n => ({ ...n, collected: false }));
    this.doorOpened = false;
    this.requiresKeyAtExit = dungeon.findTiles(TILE.DOOR).length === 0;
    this.gateRaised = false;
    this._gateFails = 0;
    this._gateOpened = false;
    this.tileMap.gateMode = false;

    // Key fragments (deeper floors): random edge shapes for the forge puzzle
    const parts = dungeon.findTiles(TILE.KEY_PART).length;
    this.keyParts = { total: parts, found: 0 };
    if (parts > 1) {
      const names = Object.keys(EDGE_SHAPES).sort(() => Math.random() - 0.5);
      this._forgeConns = names.slice(0, parts - 1);
      this._forgeFails = 0;
    }

    // Boss floor: chamber with crystals in its corners
    this.boss = null;
    if (features.boss) this._setupBossChamber();

    this.crystals = dungeon.findTiles(TILE.CRYSTAL).map((c, i) => ({
      i, tx: c.tx, ty: c.ty, x: c.tx * TS + TS / 2, y: c.ty * TS + TS / 2, cd: 0, used: false,
    }));

    // Floor features
    const sh = data.shifting || {};
    this.shifting = features.shiftingWalls
      ? new ShiftingWalls(dungeon, {
          segments: sh.segments ?? 10,
          interval: this._runOpts?.demo ? 6000 : (sh.interval ?? 8000),
          excludeRooms: this.boss ? [dungeon.exitRoom] : [],
        }) : null;

    // Time limit: after it runs out the floor starts to collapse
    this.collapse = new CollapseSystem(this._runOpts?.timeLimit ?? data.timeLimit ?? 240, {
      onTremor:   (level) => this._onTremor(level),
      onCollapse: () => this._onCollapseStart(),
      onImpact:   (x, y, hit) => this._onRockImpact(x, y, hit),
    });
    this.deadZones = features.deadZones ? this._makeDeadZones(features.deadZones) : [];
    this._setupDeadZones();
    this._wallsFrozenMs = 0;
    this._misleadTimer = 12000 + Math.random() * 8000;
    this._heartbeatTimer = 0;
    this._pulsesThisFloor = 0;
    this._seenEnemyTypes = new Set();
    this._hint = { text: '', until: 0, step: 0, flags: {} };
    this.ui.hud.setHint('');

    // Demo mode: put a Listener close by so the core loop shows immediately
    if (this._runOpts?.demo && !features.boss) this._placeDemoListener();
    if (this._runOpts?.demo && features.boss) this._placePlayerInChamber();

    this.applySettings();
    this.camera.snap(this.player);
    this._updateObjective();
  }

  _makeEnemy(type, x, y) {
    switch (type) {
      case 'stalker':  return new Stalker(x, y);
      case 'screamer': return new Screamer(x, y);
      case 'mimic':    return new Mimic(x, y);
      case 'skitter':  return new Skitterling(x, y);
      case 'warden':   return new Warden(x, y);
      default:         return new Listener(x, y);
    }
  }

  _setupBossChamber() {
    const d = this._dungeon;
    const r = d.exitRoom;
    d.setTile(r.cx, r.cy, TILE.FLOOR);   // no stairs: the way out is through it
    d.extraTargets = [{ tx: r.cx, ty: r.cy }];   // the chamber must stay reachable when walls shift
    const corners = [
      [r.x + 1, r.y + 1], [r.x + r.w - 2, r.y + 1],
      [r.x + 1, r.y + r.h - 2], [r.x + r.w - 2, r.y + r.h - 2],
    ];
    // Three crystals, the fourth corner left empty
    for (let i = 0; i < 3; i++) d.setTile(corners[i][0], corners[i][1], TILE.CRYSTAL);
    this.boss = new Boss(r.cx * TS + TS / 2, r.cy * TS + TS / 2);
    this.boss._homeX = this.boss.x; this.boss._homeY = this.boss.y;
    this._bossLastHealth = this.boss.health;
    this._bossAwakeShown = false;
    // Two listeners guard the chamber: the boss's fake echoes steer them
    this.enemies.push(this._makeEnemy('listener', (r.x + 1) * TS + TS / 2, r.cy * TS + TS / 2));
    this.enemies.push(this._makeEnemy('listener', (r.x + r.w - 2) * TS + TS / 2, r.cy * TS + TS / 2));
  }

  _placePlayerInChamber() {
    const d = this._dungeon, r = d.exitRoom;
    for (const t of d.findTiles(TILE.DOOR)) d.setTile(t.tx, t.ty, TILE.FLOOR);
    this.doorOpened = true;
    this.player.x = r.cx * TS + TS / 2;
    this.player.y = (r.y + r.h - 1) * TS + TS / 2;
    // Keep guards away from the spawn point for the demo
    this.enemies = this.enemies.filter(e => Math.hypot(e.x - this.player.x, e.y - this.player.y) > 60);
  }

  _placeDemoListener() {
    const d = this._dungeon;
    const sx = Math.floor(this.player.x / TS), sy = Math.floor(this.player.y / TS);
    const dist = d._distanceField(sx, sy);
    let best = null;
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] >= 9 && dist[i] <= 11) { best = i; break; }
    }
    if (best === null) return;
    const l = this.enemies.find(e => e.type === 'listener');
    if (!l) return;
    l.x = l._homeX = (best % d.mapW) * TS + TS / 2;
    l.y = l._homeY = Math.floor(best / d.mapW) * TS + TS / 2;
  }

  _makeDeadZones(count) {
    const d = this._dungeon;
    const rooms = d.rooms.filter(r => r !== d.spawnRoom && r !== d.exitRoom);
    const zones = [];
    for (const r of rooms) {
      if (zones.length >= count) break;
      const radius = Math.min(r.w, r.h) * TS * 0.5 + 10;
      zones.push({ x: r.cx * TS + TS / 2, y: r.cy * TS + TS / 2, r: radius, seed: Math.random() * 1000 });
    }
    return zones;
  }

  _zoneAt(x, y) {
    for (const z of this.deadZones) {
      const dx = x - z.x, dy = y - z.y;
      if (dx * dx + dy * dy <= z.r * z.r) return z;
    }
    return null;
  }

  _setupDeadZones() {
    if (!this.deadZones.length) {
      this.sonarSystem.zoneModifier = null;
      this.fog.sonarBlocker = null;
      return;
    }
    this.sonarSystem.zoneModifier = (x, y) => this._zoneAt(x, y) ? { radius: 0.4, noise: 0.25 } : null;
    this.fog.sonarBlocker = (tx, ty, ox, oy) => {
      const z = this._zoneAt(tx * TS + TS / 2, ty * TS + TS / 2);
      return !!z && z !== this._zoneAt(ox, oy);
    };
  }

  // ── Update ───────────────────────────────────────────────
  update(dt) {
    const input = this.input;
    if (input.wasPressed('mute')) {
      const m = this.audio.toggleMute();
      this.audio._saveSettings?.();
      this.ui.hud.toast(m ? 'Muted' : 'Sound on', 1200);
    }
    if (this.demoMode) this._handleDemoKeys();

    const s = this.state.current;
    if (MENU_STATES.has(s)) {
      this._updateMenuScene(dt);
    } else if (s === GAME_STATE.PLAYING) {
      this._updatePlaying(dt);
    } else if (s === GAME_STATE.PAUSED) {
      if (input.wasPressed('pause') && this.ui.current === 'pauseMenu') this.resume();
    } else if (s === GAME_STATE.GAME_OVER) {
      this._updateDeath(dt);
    } else if (s === GAME_STATE.FLOOR_TRANSITION || s === GAME_STATE.VICTORY) {
      this.tileMap?.update(dt);
      this.particles.update(dt);
    }
    input.endFrame();
  }

  _updatePlaying(dt) {
    const input = this.input, p = this.player;
    this._lastDt = dt;
    if (input.wasPressed('pause')) { this.pause(); return; }

    this.timeMs += dt;
    this.runTimeMs += dt;
    this.floorTimeMs += dt;
    this._runTimers();
    this.fog.beginFrame(this.timeMs);

    // Player movement + actions
    p.update(dt, input, this.collision, this.noiseSystem, this.audio);
    if (input.wasPressed('pulseWhisper')) p.emitPulse('whisper', this.sonarSystem, this.timeMs);
    if (input.wasPressed('pulseNormal'))  p.emitPulse('normal',  this.sonarSystem, this.timeMs);
    if (input.wasPressed('pulseScream')) {
      if (p.emitPulse('scream', this.sonarSystem, this.timeMs) === 'hoarse') {
        this.ui.hud.toast('Your voice is gone. No screams left this floor.', 1600);
      }
    }
    if (input.wasPressed('throwStone'))   this._throwStone();
    if (input.wasPressed('ability')) {
      const label = p.useAbility(this.noiseSystem, this.sonarSystem, this.timeMs, this._aimPoint());
      if (label === 'empty') this.ui.hud.toast(`${p.classData.abilityName}: no charges left this floor`, 1600);
      else if (label) this.ui.hud.toast(`${label} · ${p.abilityCharges} left`, 1200);
    }
    if (input.wasPressed('interact')) this._interact();

    // Systems
    this.noiseSystem.update(dt);
    p.noiseLevel = this.noiseSystem.currentLevel;
    this.sonarSystem.update(dt, this.timeMs);
    this._updateCrystals(dt);

    const inZone = this._zoneAt(p.x, p.y);
    this.lighting.unreliability = Math.min(1, this.dangerLevel * 0.8 + (inZone ? 0.6 : 0));
    this.lighting.update(dt, p, this.timeMs);

    this._updateStones(dt);
    this._updateEnemies(dt);
    this._updateNotes();

    if (this.shifting) {
      if (this._wallsFrozenMs > 0) {
        this._wallsFrozenMs -= dt;
        if (this._wallsFrozenMs <= 0) {
          this.tileMap.leverActive = false;
          this.ui.hud.toast('The walls begin to move again.', 1800);
          this.audio.playRumble();
        }
      } else {
        this.shifting.speedMult = this.collapse?.collapsing ? 2 : 1;
        const res = this.shifting.update(dt, p, this.enemies);
        if (res?.type === 'warn')  this._onWallsWarn(res.segments);
        if (res?.type === 'shift') this._onWallsShift(res.segments);
      }
    }
    if (this.collapse && !this._gateOpened) this.collapse.update(dt, this);
    if (this.hasGem) this._updateGem(dt);
    if (this._features.misleadingEchoes) this._updateMisleadingEchoes(dt);

    // Damage feedback
    if (p.health < this._lastHealth) this._onPlayerDamaged(this._lastHealth - p.health);
    this._lastHealth = p.health;
    if (!p.alive) { this._die(); return; }

    this.story.update(dt, this.currentFloor, this.timeMs);
    if (this._features.tutorial) this._tutorialUpdate();
    this._updateHint();
    this._updateComedy();

    this.camera.follow(p);
    this.camera.update(dt);
    this.tileMap.update(dt);
    if (!this.score.settings.reducedEffects) this.particles.update(dt);

    this._updatePrompt();
    this._updateObjective();
    this.ui.hud.update(this);
  }

  _aimPoint() {
    if (this.input.mouseAimActive) {
      return this.camera.screenToWorld(this.input.mouse.x, this.input.mouse.y);
    }
    return { x: this.player.x + this.player.aimX * CONFIG.STONE_RANGE,
             y: this.player.y + this.player.aimY * CONFIG.STONE_RANGE };
  }

  _throwStone() {
    const origin = this.player.throwStone();
    if (!origin) { this.ui.hud.toast('No stones left', 1000); return; }
    const aim = this._aimPoint();
    this.stones.push(new Stone(origin.x, origin.y, aim.x, aim.y, this.noiseSystem, this.audio));
    this.audio.playStoneThrow();
    this._hint.flags.stoneThrown = true;
  }

  _updateStones(dt) {
    for (let i = this.stones.length - 1; i >= 0; i--) {
      const st = this.stones[i];
      st.update(dt, this.collision);
      if (!st.alive) {
        this.particles.emitStoneLand(st.x, st.y);
        // Visual equivalent of the impact sound
        this.sonarSystem.emitFakeEcho(st.x, st.y, this.timeMs,
          { rgb: '245,200,66', radius: 46, kind: 'impact', sound: false });
        this.stones.splice(i, 1);
      }
    }
  }

  _updateEnemies(dt) {
    const p = this.player;
    const lanternR = this.lighting.currentRadius + 6;
    let danger = 0;
    let nearestThreat = Infinity;

    const all = this.boss ? [...this.enemies, this.boss] : this.enemies;
    for (const e of all) {
      if (!e.alive) continue;
      const prev = e.state;
      e.update(dt, this);
      const d = Math.hypot(e.x - p.x, e.y - p.y);

      // Lantern shows anything close
      if (d < lanternR && e !== this.boss) e.revealedUntil = Math.max(e.revealedUntil, this.timeMs + 250);

      if (e.state !== prev) this._onEnemyStateChange(e, prev, d);
      this._enemyVoice(e, d, dt);

      if (e !== this.boss && e.isThreat) {
        const w = e.state === ENEMY_STATE.HUNTING || e.state === ENEMY_STATE.ALERT ? 1 : 0.5;
        danger = Math.max(danger, w * Math.max(0, 1 - d / 170));
        nearestThreat = Math.min(nearestThreat, d);
      }
      if (e.isRevealed && !e.disguised && !this._seenEnemyTypes.has(e.type) && e !== this.boss) {
        this._seenEnemyTypes.add(e.type);
        this._onFirstSeen(e);
      }
    }
    this.sonarSystem.revealEntities(this.enemies, this.timeMs);

    // Boss
    if (this.boss) this._updateBoss(dt);

    // Danger: heartbeat audio + red vignette (visual equivalent)
    this.dangerLevel += (danger - this.dangerLevel) * Math.min(1, dt / 200);
    this._heartbeatTimer -= dt;
    if (this.dangerLevel > 0.12 && this._heartbeatTimer <= 0) {
      this.audio.playEnemyNear(Math.min(1, 0.3 + this.dangerLevel));
      this._heartbeatTimer = 1300 - this.dangerLevel * 800;
    }
  }

  /** Positional creature sounds: louder and more frequent as they close in */
  _enemyVoice(e, d, dt) {
    const agitated = e.isThreat;
    e._voiceT = (e._voiceT ?? Math.random() * 1500) - dt;
    if (e._voiceT > 0) return;
    if (e.disguised) return;                                                // mimics make no sound until they bite
    const base = { listener: 2200, stalker: 750, screamer: 2600, boss: 3200, skitter: 1300, warden: 1500, mimic: 500 }[e.type] || 2000;
    e._voiceT = base * (agitated ? 0.45 : 1) * (0.8 + Math.random() * 0.4);
    if (e.type === 'stalker' && e.state === ENEMY_STATE.IDLE) return;     // standing still = silent
    if (e === this.boss && (e._bossState === 'dormant' || e.isDefeated)) return;
    const range = e === this.boss ? 320 : 240;
    if (d > range) return;
    let vol = Math.pow(1 - d / range, 2);
    if (this._zoneAt(e.x, e.y) || this._zoneAt(this.player.x, this.player.y)) vol *= 0.15;  // dead zones swallow sound
    this.audio.playEnemyVoice(e.type, vol, (e.x - this.player.x) / 160, agitated);
  }

  _onEnemyStateChange(e, prev, dist) {
    const S = ENEMY_STATE;
    if ((e.state === S.INVESTIGATING) && (prev === S.IDLE || prev === S.WANDER || prev === S.RETURNING)) {
      e._engageDamage = this.player.damageTaken;
      if (dist < 220) this.audio.playEnemyAlert('listener');
    }
    if (e.state === S.HUNTING && prev !== S.HUNTING) {
      if (e._engageDamage === undefined) e._engageDamage = this.player.damageTaken;
      this.camera.shake(2, 200);
      if (e.type === 'listener' || e.type === 'screamer' || e.type === 'skitter') this.audio.playEnemyAlert(e.type);
      e.revealedUntil = Math.max(e.revealedUntil, this.timeMs + 1200);
    }
    if (e.state === S.ALERT && e.type === 'screamer') {
      e._engageDamage = this.player.damageTaken;
      e.revealedUntil = this.timeMs + 2500;
      this.ui.hud.toast('A Screamer raised the alarm!', 1600);
    }
    // Gave up = the player escaped
    if ((e.state === S.RETURNING || e.state === S.WANDER || e.state === S.IDLE) &&
        (prev === S.INVESTIGATING || prev === S.HUNTING || prev === S.ALERT)) {
      if (e._engageDamage !== undefined && e._engageDamage === this.player.damageTaken) {
        this.score.enemyAvoided();
      }
      e._engageDamage = undefined;
    }
  }

  _onFirstSeen(e) {
    const names = {
      listener: 'Listener — blind, hunts sound.',
      stalker:  'Stalker — it SEES. Stay out of its cone.',
      screamer: 'Screamer — if it notices you, it alerts everything.',
      mimic:    'MIMIC! Not every chest is a chest.',
      skitter:  'Skitterlings — they hear your footsteps. They lose interest fast.',
      warden:   'Warden — stay out of its horn pulse, or break line of sight.',
    };
    if (this._features.tutorial && e.type === 'listener') {
      this.hint(STORY.tutorial.enemy, 5000);
      this._later(5200, () => { if (!this._hint.flags.stoneThrown) this.hint(STORY.tutorial.stone, 7000); });
    } else {
      this.ui.hud.toast(names[e.type] || e.type, 2600);
    }
  }

  _updateBoss() {
    const b = this.boss, p = this.player;
    if (!b.alive) return;
    if (!this._bossAwakeShown && b._bossState !== 'dormant') {
      this._bossAwakeShown = true;
      this.camera.shake(4, 600);
      this.audio.playGrowl();
      const quiet = this._pulsesThisFloor <= 2;
      this.story.queueMessage({ text: quiet ? STORY.boss.quiet : STORY.boss.awaken, type: 'transmission', timer: 3500 });
    }
    if (b.health < this._bossLastHealth) {
      this._bossLastHealth = b.health;
      for (const c of this.crystals) c.used = false;
      this.camera.shake(6, 700);
      this.particles.emitCrystal(b.x, b.y);
      if (b.health === 2) this.story.queueMessage({ text: STORY.boss.phase2, type: 'transmission', timer: 3500 });
      if (b.health === 1) this.story.queueMessage({ text: STORY.boss.phase3, type: 'transmission', timer: 3500 });
      if (b.health <= 0) this.story.queueMessage({ text: STORY.boss.defeat, type: 'transmission', timer: 4000 });
    }
    const awake = b._bossState !== 'dormant' && b._bossState !== 'defeated';

    // Phase 2+: it edits your memory — remembered tiles near you become lies
    if (awake && b.phase >= 2) {
      this._falseMemT = (this._falseMemT ?? 4000) - this._lastDt;
      if (this._falseMemT <= 0) {
        this._falseMemT = 6500;
        this._corruptMemory(p, 7 + b.phase * 3);
      }
    }

    // Touching it hurts
    if (awake && Math.hypot(b.x - p.x, b.y - p.y) < 16 && b.canDamage()) {
      p.takeDamage(1);
      b.applyDamageCd(1200);
    }
    if (b.isDefeated && !this._victoryQueued) {
      this._victoryQueued = true;
      this._later(3000, () => this._raiseGate());
    }
  }

  /** Rewrite remembered (not currently visible) tiles near the player */
  _corruptMemory(p, count) {
    const tm = this.tileMap, d = this._dungeon;
    const ptx = Math.floor(p.x / TS), pty = Math.floor(p.y / TS);
    let changed = 0;
    for (let i = 0; i < count * 4 && changed < count; i++) {
      const tx = ptx + Math.floor(Math.random() * 15) - 7;
      const ty = pty + Math.floor(Math.random() * 11) - 5;
      if (tx <= 0 || ty <= 0 || tx >= d.mapW - 1 || ty >= d.mapH - 1) continue;
      const idx = ty * tm.w + tx;
      if (!tm.isKnown(tx, ty) || this.fog.lightLevel(idx) > 0.02) continue;
      const real = d.getTile(tx, ty);
      if (real !== TILE.WALL && real !== TILE.FLOOR) continue;
      tm.mem[idx] = real === TILE.WALL ? TILE.FLOOR : TILE.WALL;
      changed++;
    }
    if (changed && !this._hint.flags.falseMem) {
      this._hint.flags.falseMem = true;
      this.story.showWallMessage('Your memory of this room is wrong. Something is editing it.');
    }
  }

  _onPlayerPulse(pulse) {
    this._pulsesThisFloor++;
    // The Resonance learns repeated sounds and imitates them faster
    const b = this.boss;
    if (b && b._bossState !== 'dormant' && !b.isDefeated) {
      this._pulseStreak = pulse.strength === this._lastStrength ? (this._pulseStreak || 1) + 1 : 1;
      this._lastStrength = pulse.strength;
      if (this._pulseStreak === 3) {
        b._imitateInterval = Math.max(800, b._imitateInterval * 0.7);
        this.ui.hud.toast('It is learning your rhythm. Vary your pulses.', 2200);
      }
    }
    this._hint.flags.pulsed = true;
    if (pulse.strength === 'scream') this.score.addScream();
    if (this.boss) this.boss.onPlayerPulse(pulse.x, pulse.y, pulse.strength, this.timeMs);
    const now = this.timeMs;
    const c = this._comedy;
    if (c) {
      c.pulseTimes.push(now);
      if (pulse.strength === 'scream') c.screamTimes.push(now);
    }
  }

  _updateCrystals(dt) {
    for (const c of this.crystals) if (c.cd > 0) c.cd -= dt;
    if (!this._features.crystalsResonate || this.boss) return;
    // Player pulses that sweep over a crystal are re-emitted from it
    for (const pulse of this.sonarSystem.pulses) {
      if (pulse.kind !== 'player') continue;
      for (const c of this.crystals) {
        if (pulse.hitCrystals?.has(c.i)) continue;
        const d = Math.hypot(c.x - pulse.x, c.y - pulse.y);
        if (d > 6 && d <= pulse.radius) {
          (pulse.hitCrystals ||= new Set()).add(c.i);
          this.sonarSystem.emitEcho(c.x, c.y, Math.max(60, pulse.maxRadius * 0.6), this.timeMs, 0.12);
          this.particles.emitCrystal(c.x, c.y);
          if (!this._hint.flags.crystalEcho) {
            this._hint.flags.crystalEcho = true;
            this.ui.hud.toast('A crystal echoed your pulse.', 1800);
          }
        }
      }
    }
  }

  _updateNotes() {
    const p = this.player;
    for (const n of this.notes) {
      if (n.collected) continue;
      if (Math.hypot(n.x - p.x, n.y - p.y) < 12) {
        n.collected = true;
        this.story.showStoryNote(n.storyIndex, this.currentFloor);
        this.score.collectibleFound();
        this.particles.emitPickup(n.x, n.y);
      }
    }
  }

  _onWallsShift(changed) {
    this.audio.playRumble();
    this.camera.shake(2, 500);
    for (const s of changed) {
      for (const t of s.tiles) {
        const x = t.tx * TS + TS / 2, y = t.ty * TS + TS / 2;
        if (this.fog.isVisibleWorld(x, y)) this.particles.emitDust(x, y);
      }
    }
    if (this.shifting.shiftCount === 1) {
      this._later(800, () => this.story.showWallMessage('The walls weren\'t here yesterday.'));
    }
  }

  /** ~1s before walls move: rumble, grit and flickering outlines */
  _onWallsWarn(segments) {
    this.audio.playTremor(0.45);
    this.camera.shake(1.5, 800);
    for (const s of segments) {
      for (const t of s.tiles) {
        const x = t.tx * TS + TS / 2, y = t.ty * TS + TS / 2;
        if (this.fog.isVisibleWorld(x, y) || Math.hypot(x - this.player.x, y - this.player.y) < 120) {
          this.particles.emitFallingGrit(x, y - 6);
        }
      }
    }
  }

  // ── Collapse ─────────────────────────────────────────────
  _onTremor(level) {
    const msgs = {
      1: 'The dungeon groans. Under a minute before it gives way.',
      2: 'Dust pours from the ceiling. 30 seconds!',
    };
    this.audio.playTremor(level ? 1 : 0.6);
    this.camera.shake(level ? 2 + level : 1.5, level ? 1600 : 1000);
    if (msgs[level]) this.ui.hud.toast(msgs[level], 2600);
    for (let i = 0; i < (level ? 10 : 4); i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 100;
      this.particles.emitFallingGrit(this.player.x + Math.cos(a) * r, this.player.y + Math.sin(a) * r - 10);
    }
  }

  _onCollapseStart() {
    this.audio.playTremor(1.3);
    this.audio.playRumble();
    this.camera.shake(6, 2200);
    this.ui.hud.toast('THE FLOOR IS COLLAPSING. Get out — watch for falling rock.', 3200);
    this.story.showWallMessage('The ceiling remembers it was never meant to be held up.');
  }

  _onRockImpact(x, y, hit) {
    const p = this.player;
    const d = Math.hypot(x - p.x, y - p.y);
    this.particles.emitRubble(x, y);
    this.audio.playRockImpact(Math.max(0.15, 1 - d / 260));
    this.camera.shake(d < 60 ? 3.5 : 1.5, 260);
    this.noiseSystem.emitNoise(x, y, 0.35, 'collapse');
    this.sonarSystem.emitFakeEcho(x, y, this.timeMs, { rgb: '200,170,130', radius: 30, kind: 'impact', sound: false });
    // Leave rubble behind (cosmetic)
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    const idx = ty * this.tileMap.w + tx;
    if (this._dungeon.getTile(tx, ty) === TILE.FLOOR && !this.tileMap.props.has(idx)) this.tileMap.props.set(idx, 1);
    if (hit && p.takeDamage(1) !== false) {
      if (!this._hint.flags.rockHit) {
        this._hint.flags.rockHit = true;
        this.ui.hud.toast('Falling rock! Watch for the shadows.', 2200);
      }
    }
  }

  // ── Gem ──────────────────────────────────────────────────
  _updateGem(dt) {
    this._gemHumT -= dt;
    if (this._gemHumT > 0) return;
    this._gemHumT = 6500 + Math.random() * 2000;
    const p = this.player;
    this.noiseSystem.emitNoise(p.x, p.y, 0.16, 'gem');
    this.audio.playGemHum();
    this.sonarSystem.emitFakeEcho(p.x, p.y, this.timeMs,
      { rgb: this.gemKind === 'emerald' ? '40,220,130' : '230,40,70', radius: 28, kind: 'impact', sound: false });
  }

  _takeGem(tx, ty) {
    const wx = tx * TS + TS / 2, wy = ty * TS + TS / 2;
    this._dungeon.setTile(tx, ty, TILE.FLOOR);
    this.hasGem = true;
    this.score.setGem(this.gemKind);
    this.noiseSystem.playerNoiseMult = 1.5;
    this.noiseSystem.emitNoise(wx, wy, 0.45, 'pickup');
    this.audio.playPickup();
    this.audio.playCrystal(1.5);
    this.particles.emitCrystal(wx, wy);
    this.camera.shake(2, 300);
    const name = this.gemKind === 'emerald' ? 'An emerald' : 'A ruby';
    this.ui.hud.toast(`${name} the size of an eye! It hums — and the dark can hear it now.`, 3600);
    this._later(3800, () => this.hint('While you carry the gem, creatures hear you from further away. Bring it out for a big bonus.', 5500));
  }

  // ── Key fragments + forge ────────────────────────────────
  _takeKeyPart(tx, ty) {
    const wx = tx * TS + TS / 2, wy = ty * TS + TS / 2;
    this._dungeon.setTile(tx, ty, TILE.FLOOR);
    const kp = this.keyParts;
    kp.found++;
    this.audio.playPickup();
    this.particles.emitPickup(wx, wy);
    this.ui.hud.toast(kp.found >= kp.total
      ? 'All key fragments found. Join them at the sealed door.'
      : `Key fragment ${kp.found}/${kp.total}`, 2000);
  }

  _openForge(doorTx, doorTy) {
    const n = this.keyParts.total;
    const conns = this._forgeConns;
    const pieces = [];
    for (let i = 0; i < n; i++) {
      pieces.push({ id: i, left: i === 0 ? 'bow' : conns[i - 1], right: i === n - 1 ? 'teeth' : conns[i] });
    }
    // Shuffle (never already solved)
    do { pieces.sort(() => Math.random() - 0.5); } while (pieces.every((p, i) => p.id === i));
    this._openOverlay('keyForge', {
      pieces, total: n,
      message: this._forgeFails ? 'Last time the pieces would not hold. Match every tab to its notch.' : '',
      onResult: (ok) => this._onForgeResult(ok, doorTx, doorTy),
    });
  }

  _onForgeResult(ok, doorTx, doorTy) {
    this._closeOverlay();
    if (ok === null) return;
    const p = this.player;
    if (ok) {
      this.audio.playForge();
      this.particles.emitCrystal(p.x, p.y);
      p.pickupKey();
      if (this.requiresKeyAtExit) { this.ui.hud.toast('The key is whole again.', 2000); return; }
      p.useKey();
      this._openDoorsFrom(doorTx, doorTy);
      this.doorOpened = true;
      this.audio.playDoorUnlock();
      this.noiseSystem.emitNoise(doorTx * TS + TS / 2, doorTy * TS + TS / 2, 0.35, 'door');
      this.ui.hud.toast('The fragments fuse. The seal breaks.', 2000);
    } else {
      this._forgeFails++;
      this.audio.playShriek();
      this.noiseSystem.emitNoise(p.x, p.y, 0.5, 'forge');
      this.sonarSystem.emitFakeEcho(p.x, p.y, this.timeMs, { rgb: '227,75,85', radius: 70, kind: 'impact', sound: false });
      this.camera.shake(4, 450);
      this.ui.hud.toast('The fragments shriek and spring apart. Wrong order — something heard that.', 2600);
    }
  }

  // ── The last door ────────────────────────────────────────
  _raiseGate() {
    const d = this._dungeon, r = d.exitRoom;
    d.setTile(r.cx, r.cy, TILE.EXIT);
    this.tileMap.gateMode = true;
    this.gateRaised = true;
    this.audio.playRumble();
    this.camera.shake(5, 1400);
    this.particles.emitDust(r.cx * TS + TS / 2, r.cy * TS + TS / 2);
    this.sonarSystem.emitEcho(r.cx * TS + TS / 2, r.cy * TS + TS / 2, 160, this.timeMs, 0);
    this.story.queueMessage({ text: 'Where it fell, a door rises out of the floor. It has a mouth, not a lock.', type: 'wall', timer: 4000 });
  }

  _openGate() {
    this._openOverlay('nameGate', {
      attempts: this._gateFails,
      onSubmit: (name) => this._onGateName(name),
    });
  }

  /** @returns {boolean} true if the name was right */
  submitGateName(name) {
    const ok = String(name || '').trim().toLowerCase() === STORY.wife.toLowerCase();
    return ok;
  }

  _onGateName(name) {
    this._closeOverlay();
    if (name === null) return;
    const d = this._dungeon, r = d.exitRoom;
    const gx = r.cx * TS + TS / 2, gy = r.cy * TS + TS / 2;
    if (this.submitGateName(name)) {
      this._gateOpened = true;
      this.audio.playGateOpen();
      this.camera.shake(4, 2200);
      this.particles.emitCrystal(gx, gy);
      this.sonarSystem.emitEcho(gx, gy, 260, this.timeMs, 0);
      this.ui.hud.toast(`"${STORY.wife}." The stone remembers her name.`, 2600);
      this._later(2600, () => this._victory());
    } else {
      this._gateFails++;
      this.audio.playShriek();
      this.noiseSystem.emitNoise(gx, gy, 1.0, 'gate');
      this.sonarSystem.emitFakeEcho(gx, gy, this.timeMs, { rgb: '227,75,85', radius: 120, kind: 'impact', sound: false });
      this.camera.shake(6, 600);
      this.ui.hud.toast(STORY.gate.wrong, 2600);
    }
  }

  _updateMisleadingEchoes(dt) {
    this._misleadTimer -= dt;
    if (this._misleadTimer > 0) return;
    this._misleadTimer = 14000 + Math.random() * 10000;
    const a = Math.random() * Math.PI * 2, r = 90 + Math.random() * 90;
    const x = this.player.x + Math.cos(a) * r, y = this.player.y + Math.sin(a) * r;
    this.sonarSystem.emitFakeEcho(x, y, this.timeMs, { radius: 110 });
    this.noiseSystem.emitNoise(x, y, 0.35, 'misleading');
    if (Math.random() < 0.08) this.story.triggerComedyEvent('cat');
    if (!this._hint.flags.fakeEcho) {
      this._hint.flags.fakeEcho = true;
      this._later(900, () => this.ui.hud.toast('That echo wasn\'t yours.', 2200));
    }
  }

  _onPlayerDamaged(amount) {
    const p = this.player;
    this.ui.hud.flashDamage();
    this.camera.shake(5, 300);
    this.particles.emitHit(p.x, p.y);
    this.score.addDamage(amount);
  }

  // ── Interaction ──────────────────────────────────────────
  _interact() {
    const it = this.player.nearInteractable;
    if (!it) return;
    const d = this._dungeon, p = this.player;
    const wx = it.tx * TS + TS / 2, wy = it.ty * TS + TS / 2;

    switch (it.tile) {
      case TILE.KEY:
        d.setTile(it.tx, it.ty, TILE.FLOOR);
        p.pickupKey();
        this.audio.playPickup();
        this.particles.emitPickup(wx, wy);
        this.ui.hud.toast('Key acquired', 1500);
        if (this._features.tutorial) this.hint(STORY.tutorial.key, 4000);
        break;

      case TILE.KEY_PART:
        this._takeKeyPart(it.tx, it.ty);
        break;

      case TILE.GEM:
        this._takeGem(it.tx, it.ty);
        break;

      case TILE.DOOR:
        if (this.keyParts.total > 1 && !p.hasKey) {
          const kp = this.keyParts;
          if (kp.found < kp.total) {
            this.ui.hud.toast(`Sealed. Key fragments ${kp.found}/${kp.total}.`, 1600);
            this.audio.playMenuSelect();
          } else {
            this._openForge(it.tx, it.ty);
          }
          break;
        }
        if (p.useKey()) {
          this._openDoorsFrom(it.tx, it.ty);
          this.doorOpened = true;
          this.audio.playDoorUnlock();
          this.noiseSystem.emitNoise(wx, wy, 0.35, 'door');
          this.ui.hud.toast('The seal breaks', 1500);
        } else {
          this.ui.hud.toast('Locked. You need the key.', 1500);
          this.audio.playMenuSelect();
        }
        break;

      case TILE.EXIT:
        if (this.boss) {
          if (this.gateRaised && !this._gateOpened) this._openGate();
          return;
        }
        if (this.requiresKeyAtExit && !p.hasKey) {
          const kp = this.keyParts;
          if (kp.total > 1 && kp.found >= kp.total) { this._openForge(it.tx, it.ty); return; }
          this.ui.hud.toast('The stairs are sealed. Find the key.', 1600);
          return;
        }
        this._floorComplete();
        break;

      case TILE.CHEST:
        this._openChest(it.tx, it.ty);
        break;

      case TILE.SWITCH:
        this._pullLever(wx, wy);
        break;

      case TILE.CRYSTAL: {
        const c = this.crystals.find(c => c.tx === it.tx && c.ty === it.ty);
        if (!c) return;
        if (this.boss) { this._strikeBossCrystal(c); return; }
        if (c.cd > 0) { this.ui.hud.toast('Still ringing...', 800); return; }
        c.cd = 4000;
        this.sonarSystem.emitEcho(c.x, c.y, 150, this.timeMs, 0.35);
        this.particles.emitCrystal(c.x, c.y);
        break;
      }
    }
  }

  _openChest(tx, ty) {
    const p = this.player;
    const wx = tx * TS + TS / 2, wy = ty * TS + TS / 2;
    this._dungeon.setTile(tx, ty, TILE.FLOOR);
    this.audio.playChest();
    this.noiseSystem.emitNoise(wx, wy, 0.3, 'chest');
    this.particles.emitPickup(wx, wy);
    const c = this._comedy || {};
    if (!c.duckChest && Math.random() < 0.06) {
      c.duckChest = true;
      p.stonesRemaining += 1;
      this.story.triggerComedyEvent('duck');
      this.ui.hud.toast('A rubber duck. Why is there a rubber duck. (+1 stone)', 2600);
    } else if (p.health < p.maxHealth && Math.random() < 0.55) {
      p.heal(1);
      this.ui.hud.toast('A vial of something warm. +1 health', 2000);
    } else {
      const n = p.selectedClass === 'trickster' ? 2 : 1;
      p.stonesRemaining += n;
      this.ui.hud.toast(`A few stones. +${n}`, 1800);
    }
  }

  _pullLever(wx, wy) {
    this.audio.playLever();
    this.noiseSystem.emitNoise(wx, wy, 0.5, 'lever');
    this.camera.shake(2, 250);
    if (!this.shifting) { this.ui.hud.toast('Something clicks, far away.', 1500); return; }
    this._wallsFrozenMs = 25000;
    this.tileMap.leverActive = true;
    this.ui.hud.toast('The walls grind to a halt. (25s)', 2000);
  }

  _strikeBossCrystal(c) {
    const b = this.boss;
    if (!b || !b.alive || b.isDefeated) return;
    if (b._bossState === 'vulnerable') { this.ui.hud.toast('It is reeling — wait.', 1000); return; }
    if (c.used) { this.ui.hud.toast('This crystal already sang. Find another.', 1400); return; }
    c.used = true;
    b.activateCrystal();
    this.sonarSystem.emitEcho(c.x, c.y, 180, this.timeMs, 0.6);
    this.particles.emitCrystal(c.x, c.y);
    this.audio.playCrystal(0.8 + this.crystals.filter(k => k.used).length * 0.2);
  }

  _openDoorsFrom(tx, ty) {
    const d = this._dungeon;
    const stack = [[tx, ty]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (d.getTile(x, y) !== TILE.DOOR) continue;
      d.setTile(x, y, TILE.FLOOR);
      this.particles.emitDust(x * TS + TS / 2, y * TS + TS / 2);
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
  }

  _updatePrompt() {
    const it = this.player.nearInteractable;
    const k = this.input.usingTouch ? 'USE' : 'E';
    if (!it) { this.promptText = ''; return; }
    switch (it.tile) {
      case TILE.KEY:     this.promptText = `[${k}] Take the key`; break;
      case TILE.DOOR: {
        const kp = this.keyParts;
        if (kp.total > 1 && !this.player.hasKey) {
          this.promptText = kp.found >= kp.total ? `[${k}] Join the key fragments` : `Sealed — key fragments ${kp.found}/${kp.total}`;
        } else this.promptText = this.player.hasKey ? `[${k}] Unlock the door` : 'Locked — needs a key';
        break;
      }
      case TILE.EXIT:    this.promptText = this.boss ? (this.gateRaised && !this._gateOpened ? `[${k}] Speak to the last door` : '') : `[${k}] Descend`; break;
      case TILE.KEY_PART: this.promptText = `[${k}] Take the key fragment`; break;
      case TILE.GEM:     this.promptText = `[${k}] Take the ${this.gemKind} (it hums — creatures will hear you)`; break;
      case TILE.CRYSTAL: this.promptText = `[${k}] Strike the crystal`; break;
      case TILE.CHEST:   this.promptText = `[${k}] Open the chest (creaks)`; break;
      case TILE.SWITCH:  this.promptText = this.shifting
        ? (this._wallsFrozenMs > 0 ? `Walls frozen · ${Math.ceil(this._wallsFrozenMs / 1000)}s` : `[${k}] Pull the lever (freezes walls, loud)`)
        : `[${k}] Pull the lever`; break;
      default:           this.promptText = '';
    }
    if (this._features.tutorial && it.tile === TILE.DOOR && !this.player.hasKey && !this._hint.flags.door) {
      this._hint.flags.door = true; this.hint(STORY.tutorial.door, 3500);
    }
  }

  _updateObjective() {
    const p = this.player;
    if (!p) return;
    if (this.boss) {
      const b = this.boss;
      if (!this.doorOpened) this.objectiveText = this._keyObjective('the chamber door');
      else if (b._bossState === 'dormant') this.objectiveText = 'Strike a resonance crystal';
      else if (b.isDefeated) this.objectiveText = this.gateRaised ? 'The last door: speak her name' : '...';
      else this.objectiveText = `Silence The Resonance · crystals ${this.crystals.filter(c => c.used).length}/3 · cores ${b.health}`;
      return;
    }
    if (this.requiresKeyAtExit) this.objectiveText = p.hasKey ? 'Reach the stairs' : 'Find the key';
    else if (this.doorOpened) this.objectiveText = 'Descend the stairs';
    else this.objectiveText = this._keyObjective('the sealed door');
  }

  _keyObjective(doorName) {
    const p = this.player, kp = this.keyParts;
    if (p.hasKey) return `Unlock ${doorName}`;
    if (kp.total > 1) {
      return kp.found >= kp.total ? `Join the fragments at ${doorName}` : `Find key fragments ${kp.found}/${kp.total}`;
    }
    return doorName === 'the sealed door' ? 'Find the key' : 'Find the key to the chamber';
  }

  // ── Floor end / death / victory ──────────────────────────
  _floorComplete() {
    const noise = this.noiseSystem.totalNoise;
    this.score.floorCleared(this.currentFloor, noise);
    this.score.addNoise(noise);
    this.audio.playFloorClear();
    // No free healing between floors — only chests restore health
    this._carry = { health: this.player.health, stones: this.player.stonesRemaining, hasGem: this.hasGem };
    const memory = STORY.memories[this.floors.currentFloor];
    if (this.floors.nextFloor()) {
      if (memory) this._showMemory(memory, () => this._showFloorCard());
      else this._showFloorCard();
    }
    else this._victory(true);
  }

  _die() {
    this.state.transition(GAME_STATE.GAME_OVER);
    this._deathTimer = 1600;
    this.audio.playDeath();
    this.particles.emitDeath(this.player.x, this.player.y);
    this.camera.shake(6, 500);
    this._setMobileControls(false);
    this.ui.hud.setHint('');
  }

  _updateDeath(dt) {
    this.particles.update(dt);
    this.camera.update(dt);
    this.tileMap.update(dt);
    if (this._deathTimer > 0) {
      this._deathTimer -= dt;
      if (this._deathTimer <= 0) {
        this.score.addNoise(this.noiseSystem.totalNoise);
        const summary = this.score.endRun(false, this.runTimeMs / 1000);
        this.ui.hud.hide();
        this.ui.show('deathScreen', summary);
      }
    }
  }

  _victory(alreadyCounted = false) {
    if (this.state.is(GAME_STATE.VICTORY)) return;
    if (!alreadyCounted) {
      const noise = this.noiseSystem.totalNoise;
      this.score.floorCleared(this.currentFloor, noise);
      this.score.addNoise(noise);
    }
    this.state.transition(GAME_STATE.VICTORY);
    this._victoryQueued = false;
    const summary = this.score.endRun(true, this.runTimeMs / 1000);
    this.audio.playFloorClear();
    this.ui.hud.hide();
    this._setMobileControls(false);
    this.ui.show('victoryScreen', summary);
  }

  // ── Tutorial (floor 1, taught through play) ──────────────
  hint(text, ms = 4000) {
    this._hint.text = text;
    this._hint.until = this.timeMs + ms;
  }

  _updateHint() {
    const h = this._hint;
    this.ui.hud.setHint(this.timeMs < h.until ? h.text : '');
  }

  _tutorialStart() {
    this._hint.step = 0;
    this._hint.startX = this.player.x; this._hint.startY = this.player.y;
    this.hint(this.input.usingTouch || this.isTouchDevice
      ? 'Use the left stick to move. Your lantern only reaches a few steps.'
      : STORY.tutorial.move, 60000);
  }

  _tutorialUpdate() {
    const h = this._hint, p = this.player;
    if (h.step === 0 && Math.hypot(p.x - h.startX, p.y - h.startY) > 40) {
      h.step = 1;
      this.hint(this.isTouchDevice ? 'Tap SONAR to send a pulse.' : STORY.tutorial.pulse, 60000);
    } else if (h.step === 1 && h.flags.pulsed) {
      h.step = 2;
      this.hint(STORY.tutorial.pulseAfter, 4500);
      this._later(4800, () => this.hint(STORY.tutorial.strengths, 5000));
    } else if (h.step === 2 && this.floorTimeMs > 75000 && !h.flags.ability) {
      h.flags.ability = true;
      this.hint(STORY.tutorial.ability + ` (${p.classData.abilityName})`, 5000);
    }
    const it = p.nearInteractable;
    if (it && it.tile === TILE.EXIT && !h.flags.exit) { h.flags.exit = true; this.hint(STORY.tutorial.exit, 3000); }
  }

  // ── Comedy (rare) ────────────────────────────────────────
  _updateComedy() {
    const c = this._comedy;
    if (!c) return;
    const now = this.timeMs;
    c.screamTimes = c.screamTimes.filter(t => now - t < 20000);
    c.pulseTimes  = c.pulseTimes.filter(t => now - t < 8000);
    if (!c.sleptWall && c.screamTimes.length >= 3) {
      c.sleptWall = true;
      this.story.showWallMessage('Please stop screaming. I\'m trying to sleep.');
    }
    if (!c.nicePing && c.pulseTimes.length >= 6) {
      c.nicePing = true;
      this.story.showWallMessage('Nice ping.');
    }
    if (!c.fakeScare && this.currentFloor >= 2 && this.floorTimeMs > 70000 && Math.random() < 0.0004) {
      c.fakeScare = true;
      this._fakeScare();
    }
  }

  _fakeScare() {
    this.audio.playGrowl();
    this.camera.shake(4, 1200);
    this.dangerLevel = 0.8;
    this._later(1500, () => this.story.triggerComedyEvent('duck'));
  }

  _handleDemoKeys() {
    const i = this.input;
    if (i.wasPressed('demoRun'))  this.startRun('scout', { seed: 20261220, demo: true });
    if (i.wasPressed('demoBoss')) this.startRun(this.selectedClass || 'scout', { seed: 777, floor: FLOORS.length - 1, demo: true });
    if (i.wasPressed('demoComedy') && this.state.is(GAME_STATE.PLAYING)) {
      const pick = ['fake', 'cat', 'wall_hi', 'opera'][Math.floor(Math.random() * 4)];
      if (pick === 'fake') this._fakeScare();
      else if (pick === 'opera') { this.audio.playOpera(); this.story.showWallMessage('(an off-key aria echoes from the dark)'); }
      else this.story.triggerComedyEvent(pick);
    }
  }

  // Timers in game time (pause-safe, cleared on floor load)
  _later(ms, fn) { this._timers.push({ at: this.timeMs + ms, fn }); }
  _runTimers() {
    if (!this._timers.length) return;
    const due = this._timers.filter(t => t.at <= this.timeMs);
    if (!due.length) return;
    this._timers = this._timers.filter(t => t.at > this.timeMs);
    for (const t of due) t.fn();
  }

  // ── Menu background scene ────────────────────────────────
  _initMenuScene() {
    const gen = new DungeonGenerator(2, 4242).generate();
    const tm  = new TileMap(gen, FLOORS[0].palette);
    const fog = new FogOfWar(tm);
    const sonar = new SonarSystem(new NoiseSystem(), fog, null);
    const cam = new Camera();
    cam.lerp = 0.01;
    const room = gen.rooms[0];
    cam.snap({ x: room.cx * TS, y: room.cy * TS });
    this.menu = { gen, tm, fog, sonar, cam, time: 0, roomIdx: 0, roomTimer: 0, pulseTimer: 900 };
  }

  _updateMenuScene(dt) {
    const m = this.menu;
    m.time += dt;
    m.fog.beginFrame(m.time);
    m.roomTimer += dt;
    if (m.roomTimer > 9000) { m.roomTimer = 0; m.roomIdx = (m.roomIdx + 1) % m.gen.rooms.length; }
    const r = m.gen.rooms[m.roomIdx];
    m.cam.follow({ x: r.cx * TS, y: r.cy * TS });
    m.cam.update(dt);
    m.pulseTimer -= dt;
    if (m.pulseTimer <= 0) {
      m.pulseTimer = 3400;
      const cx = m.cam.x + W / 2, cy = m.cam.y + H / 2;
      m.sonar.emitPulse(cx, cy, 'normal', m.time, { ignoreCooldown: true, radiusMult: 1.4 });
    }
    m.sonar.update(dt, m.time);
    m.tm.update(dt);
  }

  // ── Render ───────────────────────────────────────────────
  render() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = CONFIG.COLOR.BG;
    ctx.fillRect(0, 0, W, H);

    if (MENU_STATES.has(this.state.current) || !this.tileMap) {
      this._renderMenuScene(ctx);
      return;
    }

    const cam = this.camera;
    const zoom = cam.zoom || 1;
    const vw = cam.viewW, vh = cam.viewH;
    const wctx = zoom === 1 ? ctx : this._worldBuffer(vw, vh);
    if (wctx !== ctx) {
      wctx.setTransform(1, 0, 0, 1, 0, 0);
      wctx.imageSmoothingEnabled = false;
      wctx.fillStyle = CONFIG.COLOR.BG;
      wctx.fillRect(0, 0, vw, vh);
    }
    const reduced = this.score.settings.reducedEffects;

    cam.begin(wctx);
    this.tileMap.render(wctx, cam, this.fog);
    this._renderShiftWarnings(wctx);
    this._renderDeadZones(wctx);
    this._renderCrystalStates(wctx);
    this._renderNotes(wctx);
    this.collapse?.renderShadows(wctx);
    for (const s of this.stones) s.render(wctx);
    for (const e of this.enemies) e.renderAlways?.(wctx);
    for (const e of this.enemies) e.render(wctx, this.timeMs);
    if (this.boss) this.boss.render(wctx, this.timeMs);
    if (!this.state.is(GAME_STATE.GAME_OVER)) this.player.render(wctx);
    this.sonarSystem.render(wctx);
    if (!reduced) this.particles.render(wctx);
    this.collapse?.renderFalling(wctx);
    this.lighting.renderMotes(wctx, this.player, this.timeMs);
    cam.end(wctx);

    this.lighting.renderDarkness(wctx, this.player, cam, vw, vh);
    if (wctx !== ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this._wb, 0, 0, vw, vh, 0, 0, vw * zoom, vh * zoom);
    }
    this.fog.render(ctx, W, H);
    this._renderCollapseHaze(ctx);
    this._renderOffscreenMarkers(ctx);

    if (this.state.is(GAME_STATE.FLOOR_TRANSITION)) {
      ctx.fillStyle = 'rgba(5,6,10,0.75)';
      ctx.fillRect(0, 0, W, H);
    }
  }

  /** Offscreen buffer for the zoomed world view */
  _worldBuffer(w, h) {
    if (!this._wb || this._wb.width !== w || this._wb.height !== h) {
      this._wb = document.createElement('canvas');
      this._wb.width = w; this._wb.height = h;
      this._wbCtx = this._wb.getContext('2d', { alpha: false });
    }
    return this._wbCtx;
  }

  /** Walls about to move flicker amber */
  _renderShiftWarnings(ctx) {
    const plan = this.shifting?.planned;
    if (!plan || !plan.length) return;
    const on = Math.floor(this.timeMs / 110) % 2 === 0;
    ctx.strokeStyle = on ? 'rgba(245,170,60,0.75)' : 'rgba(245,170,60,0.3)';
    ctx.lineWidth = 1;
    for (const s of plan) {
      for (const t of s.tiles) {
        const x = t.tx * TS + TS / 2, y = t.ty * TS + TS / 2;
        if (!this.fog.isVisibleWorld(x, y) && !this.tileMap.isKnown(t.tx, t.ty)) continue;
        ctx.strokeRect(t.tx * TS + 1.5, t.ty * TS + 1.5, TS - 3, TS - 3);
        if (on) { ctx.fillStyle = 'rgba(245,170,60,0.12)'; ctx.fillRect(t.tx * TS + 2, t.ty * TS + 2, TS - 4, TS - 4); }
      }
    }
  }

  /** Brown dust haze + red edge pulse while the floor collapses */
  _renderCollapseHaze(ctx) {
    const c = this.collapse;
    if (!c) return;
    const k = c.intensity;
    if (k <= 0) return;
    ctx.fillStyle = `rgba(90,75,60,${(k * 0.1).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
    if (c.collapsing && !this.score.settings.reducedEffects) {
      const a = 0.07 + 0.05 * Math.sin(this.timeMs / 220);
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.62, W / 2, H / 2, H * 1.05);
      g.addColorStop(0, 'rgba(227,75,85,0)');
      g.addColorStop(1, `rgba(227,75,85,${a.toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  }

  _renderMenuScene(ctx) {
    const m = this.menu;
    m.cam.begin(ctx);
    m.tm.render(ctx, m.cam, m.fog);
    m.sonar.render(ctx);
    m.cam.end(ctx);
    m.fog.render(ctx, W, H);
    ctx.fillStyle = 'rgba(9,11,18,0.35)';
    ctx.fillRect(0, 0, W, H);
  }

  /** Boss floor: show which crystals still need striking */
  _renderCrystalStates(ctx) {
    if (!this.boss || this.boss._bossState === 'defeated') return;
    const t = this.timeMs;
    for (const c of this.crystals) {
      if (!this.tileMap.isKnown(c.tx, c.ty)) continue;
      if (c.used) {
        ctx.strokeStyle = 'rgba(122,143,166,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(c.x, c.y, 9, 0, Math.PI * 2); ctx.stroke();
      } else {
        const r = 9 + (t % 1200) / 1200 * 8;
        ctx.strokeStyle = `rgba(200,170,255,${(0.8 - (r - 9) / 10).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  _renderNotes(ctx) {
    const t = this.timeMs;
    for (const n of this.notes) {
      if (n.collected) continue;
      const tx = Math.floor(n.x / TS), ty = Math.floor(n.y / TS);
      const lit = this.fog.isVisibleWorld(n.x, n.y);
      if (!lit && !this.tileMap.isKnown(tx, ty)) continue;
      ctx.globalAlpha = lit ? 1 : 0.3;
      const x = Math.round(n.x), y = Math.round(n.y + Math.sin(t / 300) * 1);
      ctx.fillStyle = 'rgba(245,200,66,0.18)';
      ctx.fillRect(x - 5, y - 6, 10, 12);
      ctx.fillStyle = '#D8CBA8';
      ctx.fillRect(x - 3, y - 4, 6, 8);
      ctx.fillStyle = '#8C7E5E';
      ctx.fillRect(x - 2, y - 2, 4, 1); ctx.fillRect(x - 2, y, 4, 1); ctx.fillRect(x - 2, y + 2, 3, 1);
      ctx.globalAlpha = 1;
    }
  }

  _renderDeadZones(ctx) {
    if (!this.deadZones.length) return;
    const t = this.timeMs;
    for (const z of this.deadZones) {
      const near = Math.hypot(z.x - this.player.x, z.y - this.player.y) < z.r + 160;
      if (!near && !this.tileMap.isKnown(Math.floor(z.x / TS), Math.floor(z.y / TS))) continue;
      ctx.strokeStyle = 'rgba(138,104,199,0.22)';
      ctx.setLineDash([2, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // Static
      let s = Math.floor(t / 90) + z.seed;
      ctx.fillStyle = 'rgba(160,140,210,0.25)';
      for (let i = 0; i < 18; i++) {
        s = (s * 9301 + 49297) % 233280;
        const a = (s / 233280) * Math.PI * 2;
        s = (s * 9301 + 49297) % 233280;
        const r = Math.sqrt(s / 233280) * z.r;
        ctx.fillRect(Math.round(z.x + Math.cos(a) * r), Math.round(z.y + Math.sin(a) * r), 1, 1);
      }
    }
  }

  /** Arrows at the screen edge pointing to revealed off-screen creatures */
  _renderOffscreenMarkers(ctx) {
    const cam = this.camera, m = 10;
    const list = this.boss && this.boss._alpha > 0.5 ? [...this.enemies, this.boss] : this.enemies;
    for (const e of list) {
      if (!e.alive || !e.isRevealed || e.disguised) continue;
      const z = cam.zoom || 1;
      const sx = (e.x - cam.x) * z, sy = (e.y - cam.y) * z;
      if (sx >= 0 && sx <= W && sy >= 0 && sy <= H) continue;
      const cx = W / 2, cy = H / 2;
      const ang = Math.atan2(sy - cy, sx - cx);
      const k = Math.min((W / 2 - m) / Math.abs(Math.cos(ang) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(ang) || 1e-6));
      const x = cx + Math.cos(ang) * k, y = cy + Math.sin(ang) * k;
      const col = e.state === ENEMY_STATE.HUNTING || e.state === ENEMY_STATE.ALERT ? '227,75,85'
        : e.state === ENEMY_STATE.INVESTIGATING ? '245,200,66' : '170,180,195';
      const fade = Math.min(1, (e.revealedUntil - this.timeMs) / 700);
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.rotate(ang);
      ctx.fillStyle = `rgba(${col},${(0.85 * fade).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(5, 0); ctx.lineTo(-3, -4); ctx.lineTo(-1, 0); ctx.lineTo(-3, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}
