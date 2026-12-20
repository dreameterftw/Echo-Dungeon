# ECHO DUNGEON

> *Sound is your only vision. But the dungeon is listening.*

A pixel-art stealth-horror browser game. You explore a pitch-black dungeon using **sonar pulses**: every pulse reveals walls, items and creatures for a few seconds. And every pulse is a noise that the creatures can hear.

**Live demo:** https://dreameterftw.github.io/Echo-Dungeon/

## Story
Elias Marrow digs gems for a living. Before he leaves for the sealed Hollowdeep mine, his wife **Lena** presses her hand to his lantern: *"If you get lost down there, say my name."* A cave-in seals the tunnel behind him. The only way out is down.

After every floor, Elias gets a **flash of memory** of Lena, and each one is more corrupted than the last: the dungeon is feeding on what he loves. At the bottom, the last door has no lock. It asks for her name.

---

## How to play

Find the **key**, open the **sealed door**, and take the **stairs** down. Five floors. At the bottom is **The Resonance**, a thing that copies every sound you make.

| Keyboard / mouse | Action |
|---|---|
| WASD / Arrows | Move |
| Space / F / Right-click | Sonar pulse |
| Q | Whisper pulse: quiet, short range |
| R | Scream pulse: loud, huge range |
| G / Left-click | Throw a stone (aims at the cursor) |
| E | Interact (key, door, crystal, stairs) |
| C | Class ability |
| Esc / P | Pause |
| M | Mute |

**Touch:** left thumb joystick, right thumb action buttons. Landscape is recommended.

### Rules of the dark
- Your lantern lights only a few steps. Pulses reveal the area for about 3 seconds.
- Anything you've seen stays on your map, dimly. **The map is your memory, not the truth.** On Floor 3 the walls move and your memory doesn't update.
- Louder sounds carry further. A whisper reaches about 4 tiles, a scream about 16.
- `?` above a creature means it's investigating. `!` means it's hunting you. Red arrows at the screen edge point to revealed creatures off-screen.

### Creatures
- **Listener**: blind and hunts sound. Distract it with stones.
- **Stalker**: patrols and sees in a cone. Break line of sight.
- **Screamer**: if it notices you, it shrieks and alerts everything nearby.
- **Mimic** (floor 2+): looks exactly like a supply chest, even on sonar. Real chests show an `[E]` prompt; Mimics don't.
- **Skitterlings** (floor 2+): fast packs of three that hear your footsteps but lose interest quickly.
- **Warden** (floor 4+): a slow guard that sends out its own sonar pulses. If the red ring sweeps over you in its line of sight, it hunts you. Its pulses also reveal the map to you.

### Limited resources
Each floor you get **3 screams** and a few **class-ability charges** (Sneak 3, Scout 2, Trickster 3). Health does **not** come back between floors; only chests heal.

### Classes
| Class | Passive | Ability (C) |
|---|---|---|
| Sneak | Nearly silent footsteps, 3 stones | Silent Pulse ×3 per floor: a pulse that makes no noise |
| Scout | +30% pulse range, 2 stones | Deep Sonar ×2 per floor: huge reveal at normal noise |
| Trickster | 5 stones | Decoy Echo ×3 per floor: throw a sound where you aim |

### Pressure
- **Collapse timer:** every floor has a time limit. Tremors warn you at 60s and 30s. When it runs out the floor collapses: rocks fall (watch for the shadow and red ring), the impacts draw creatures toward you, and the walls shift twice as fast.
- **Zoom:** each floor deeper zooms in further, so you see less around you.
- **Key fragments:** on floors 3–5 the key is broken into 3, 4 and 5 pieces. At the sealed door, join them in order: the ring first, the teeth last, with every tab matching the next piece's notch. A wrong fit shrieks through the dungeon.
- **The gem (optional):** a ruby or emerald hides on one of floors 2–4. Escaping with it is worth **+2500**, but it hums, and while you carry it every sound you make carries 50% further.
- **Shifting walls (floors 3–5):** wall segments in rooms *and* corridors rise and sink. They rumble and flicker amber about a second before they move.

### Floors
1. **The Forgotten Entry**: tutorial, Listeners
2. **The Echo Halls**: resonance crystals re-emit your pulses; misleading echoes
3. **The Shifting Maze**: moving walls, the Stalker
4. **The Silent Depths**: dead zones that swallow sonar, Screamers
5. **The Resonance Chamber**: the boss, then the last door (type her name). Strike all three crystals to crack a core (three cores). It imitates your pulses, lures guards with fake echoes, and from phase 2 it edits your memory of the room. Vary your pulses: it learns rhythms.

## Features
- Procedural, **seeded**, provably solvable dungeons (flood-fill validated)
- Pixel-art creatures with distinct silhouettes and **positional audio**: each creature has its own sound that pans and grows louder as it approaches (sound dies in dead zones)
- Supply chests (stones or health, but they creak) and levers that freeze the shifting walls
- A boss that imitates your pulses, learns repeated sounds, and **rewrites your remembered map**
- Three visibility states: visible, remembered (can be outdated), unknown
- FSM enemy AI with BFS pathfinding and sound propagation scaled by loudness
- 100% procedural pixel art and Web Audio sound. No external assets.
- Daily Seed: everyone gets the same dungeon each day
- Local top-10 leaderboard and achievements (stored only in this browser)
- Settings: three volume sliders, mute, screen shake, reduced effects, high-contrast pulse colours, FPS counter
- Works offline after the first visit (service worker)

## Run locally
ES modules need an HTTP server (opening `index.html` directly will not work):

```bash
python -m http.server 8080
# then open http://localhost:8080
```

### Tests
```bash
npm test                              # headless logic tests (generator solvability etc.)
node tests/browser-smoke.js           # full playthrough in headless Edge/Chrome (server must be running)
node tests/browser-smoke.js "C:/Program Files/Google/Chrome/Application/chrome.exe"
```

### Demo mode (for judges)
Open `index.html?demo=1`, then:
- **J**: quick demo run (a Listener nearby, walls already shifting)
- **B**: jump straight into the boss chamber
- **X**: trigger a comedy event

## Deploy (GitHub Pages)
Served from the `gh-pages` branch (a copy of the stable build). All paths are relative and there's no build step: to redeploy, push the latest build to `gh-pages`.

## Tech
HTML5 Canvas 2D (480×270 internal, integer-scaled) · Web Audio API · Vanilla JS ES modules · LocalStorage · Service Worker. No frameworks, no backend, no paid services.

## Team
- Developer 1: core gameplay & world
- Developer 2: experience, interface & audio

See [`docs/INTEGRATION.md`](docs/INTEGRATION.md) for file ownership and interfaces.

## Credits
All code, art and audio were created for this project and generated procedurally at runtime.
