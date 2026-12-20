# Echo Dungeon: Integration Contract

How the two developers' systems connect. If you change anything in **Interfaces** below, update this file in the same commit.

## File ownership

| Person 1: Core gameplay & world | Person 2: Experience, UI & audio |
|---|---|
| `src/core/` (except AudioManager) | `src/ui/` |
| `src/world/` | `src/data/` |
| `src/entities/` | `src/core/AudioManager.js` |
| `src/systems/SonarSystem.js`, `NoiseSystem.js`, `LightingSystem.js` | `src/systems/StorySystem.js`, `ScoreSystem.js`, `ParticleSystem.js` |
| `tests/run-tests.js` | `style.css`, `README.md`, `index.html` |

**Shared (coordinate before editing):** `src/game.js`, `src/main.js`, `src/config.js`, `docs/INTEGRATION.md`.
`game.js` is the glue. Keep changes there small and tell the other person.

## Architecture

```
main.js ── creates ──> Game (game.js)
                         ├─ core:     StateManager, InputManager, Camera, AudioManager, GameLoop
                         ├─ world:    FloorManager → DungeonGenerator + TileMap, FogOfWar, Collision, ShiftingWalls
                         ├─ entities: Player, Listener/Stalker/Screamer (Enemy), Boss, Stone
                         ├─ systems:  SonarSystem, NoiseSystem, LightingSystem, ParticleSystem, StorySystem, ScoreSystem
                         └─ ui:       UIManager → MainMenu, ClassSelect, HUD, PauseMenu, Death/Victory, Settings, FloorCard, Info
```

- **Rendering:** the world is drawn on a 480×270 canvas (pixel art, integer-scaled). **All menus and the HUD are DOM overlays** (`src/ui/`), so text is sharp and buttons are accessible.
- **Time:** `game.timeMs` is game time. It only advances while `PLAYING`, so pause freezes reveals, cooldowns and timers. Use `game._later(ms, fn)` for delayed game events, never `setTimeout`.
- **Input:** actions are one-shot per frame (`input.wasPressed('pulseNormal')`). They're cleared in `endFrame()`.

## Game states (`GAME_STATE`)
`MENU → CLASS_SELECT → FLOOR_TRANSITION → PLAYING ⇄ PAUSED → GAME_OVER | VICTORY`

UI changes go through `game.ui.show(screenName, data)`. Game flow goes through `game.startRun()`, `pause()`, `resume()`, `restartFloor()`, `restartRun()` and `toMenu()`.

## Interfaces

**Game**: `player, dungeon, enemies, camera, currentFloor, gameState, audio, score, collision, noiseSystem, sonarSystem, story, timeMs, floors, ui`

**Player**: `x, y, vx, vy, health, maxHealth, selectedClass, classData, noiseLevel, stonesRemaining, hasKey`
`update(dt, input, collision, noise, audio)`, `emitPulse(strength, sonar, timeMs)`, `throwStone()`, `useAbility(noise, sonar, timeMs, aim)`, `takeDamage(n)`
(Interaction is handled by `game._interact()`, which uses `player.nearInteractable`.)

**SonarSystem**: `emitPulse(x, y, strength, timeMs, {radiusMult, noiseMult, silent, ignoreCooldown})`, `emitEcho(...)`, `emitFakeEcho(...)`, `update(dt, timeMs)`, `render(ctx)`, `revealEntities(list, timeMs)`, `getRevealedEntities()`, `getCooldownFraction(strength)`, `pulses`

**NoiseSystem**: `emitNoise(x, y, intensity 0..1, source)`, `getRecentNoiseEvents()`, `getMostIntenseNear(x, y, hearRadius)`, `update(dt)`, `totalNoise`, `currentLevel`
A noise of intensity *i* is audible within `i × CONFIG.NOISE_RANGE × (hearRadius / 200)` px.

**Enemy** (base for Listener/Stalker/Screamer/Boss): `x, y, state, alive, revealedUntil, isRevealed, isThreat`, `update(dt, game)`, `render(ctx, timeMs)`, `investigate(x, y)`

**AudioManager**: every `play*()` method is a no-op until `init()` succeeds after a user gesture. It must never throw.

**StorySystem**: `queueMessage({text, type: 'note'|'transmission'|'wall'|'comedy', timer})`, `showStoryNote`, `showWallMessage`, `showTransmission`, `activeMessage` (the HUD renders it)

**ScoreSystem**: `startRun`, `floorCleared(n, noise)`, `enemyAvoided`, `collectibleFound`, `endRun(won, seconds)` → summary, `getLeaderboard()`, `settings`, `updateSettings()`

## Data files (Person 2 can tune without touching code)
- `data/floors.js`: names, palettes, enemy counts, crystals, feature flags (`tutorial`, `crystalsResonate`, `misleadingEchoes`, `shiftingWalls`, `deadZones`, `boss`)
- `data/story.js`: notes, transmissions, tutorial hints, boss lines, ending, credits
- `data/achievements.js`: `{ id, name, desc, check(runSummary) }`

## Git workflow
- `main` is always playable. Work on `feature/gameplay` (P1) or `feature/ui-audio` (P2).
- Before merging: `npm test` and `node tests/browser-smoke.js` must pass with **no console errors**.
- Merge small milestones often. Don't reformat files you don't own.
