// ============================================================
// ECHO DUNGEON — UIManager
// Owns all DOM screens; only one full screen visible at a time.
// ============================================================
import { h } from './dom.js';
import { MainMenu }      from './MainMenu.js';
import { ClassSelect }   from './ClassSelect.js';
import { HUD }           from './HUD.js';
import { PauseMenu }     from './PauseMenu.js';
import { DeathScreen }   from './DeathScreen.js';
import { VictoryScreen } from './VictoryScreen.js';
import { SettingsMenu }  from './SettingsMenu.js';
import { HowToPlay, Records, Credits } from './InfoScreens.js';
import { FloorCard }     from './FloorCard.js';
import { Cutscene }      from './Cutscene.js';
import { KeyForge }      from './KeyForge.js';
import { NameGate }      from './NameGate.js';

export class UIManager {
  constructor(appRoot, game) {
    this.root = h('div', { id: 'ui' });
    appRoot.appendChild(this.root);

    this.hud = new HUD(this.root, game);
    this.screens = {
      mainMenu:      new MainMenu(this.root, game),
      classSelect:   new ClassSelect(this.root, game),
      pauseMenu:     new PauseMenu(this.root, game),
      deathScreen:   new DeathScreen(this.root, game),
      victoryScreen: new VictoryScreen(this.root, game),
      settings:      new SettingsMenu(this.root, game),
      howTo:         new HowToPlay(this.root, game),
      records:       new Records(this.root, game),
      credits:       new Credits(this.root, game),
      floorCard:     new FloorCard(this.root, game),
      cutscene:      new Cutscene(this.root, game),
      keyForge:      new KeyForge(this.root, game),
      nameGate:      new NameGate(this.root, game),
    };
    this.current = null;

    // Esc closes sub-screens back to their parent
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.current) return;
      const backMap = { howTo: 'mainMenu', records: 'mainMenu', credits: 'mainMenu', classSelect: 'mainMenu' };
      if (this.current === 'settings') this.screens.settings._back();
      else if (backMap[this.current]) this.show(backMap[this.current]);
    });
  }

  show(name, data) {
    for (const [k, s] of Object.entries(this.screens)) {
      if (k !== name && s.visible) s.hide();
    }
    this.current = name;
    this.screens[name]?.show(data);
  }

  hideAll() {
    for (const s of Object.values(this.screens)) if (s.visible) s.hide();
    this.current = null;
  }
}
