// ============================================================
// ECHO DUNGEON — How to Play, Records (local leaderboard), Credits
// ============================================================
import { Screen, h, clear, formatTime } from './dom.js';
import { STORY } from '../data/story.js';

export class HowToPlay extends Screen {
  constructor(root, game) {
    super(root, game, 'howTo', 'overlay-screen wide');
    const row = (k, v) => h('tr', {}, h('td', { class: 'k' }, k), h('td', {}, v));
    this.el.append(
      h('h2', { class: 'screen-title' }, 'How to Play'),
      h('p', { class: 'screen-sub' }, 'Every sound reveals something — but it might also reveal you.'),
      h('div', { class: 'howto-grid' },
        h('div', {},
          h('h3', {}, 'Keyboard & mouse'),
          h('table', { class: 'controls' },
            row('WASD / Arrows', 'Move'),
            row('Space / F / Right-click', 'Sonar pulse'),
            row('Q', 'Whisper pulse — quiet, short range'),
            row('R', 'Scream pulse — loud, huge range'),
            row('G / Left-click', 'Throw a stone (aims at the cursor)'),
            row('E', 'Interact: keys, doors, crystals, exit'),
            row('C', 'Class ability'),
            row('Esc / P', 'Pause'),
            row('M', 'Mute'),
          ),
          h('h3', {}, 'Touch'),
          h('p', {}, 'Left thumb: joystick. Right thumb: pulse, stone, use and ability buttons.'),
        ),
        h('div', {},
          h('h3', {}, 'The rules of the dark'),
          h('ul', { class: 'rules' },
            h('li', {}, 'Your lantern shows only a few steps. Pulses reveal walls, items and creatures for a few seconds.'),
            h('li', {}, 'Everything you reveal stays on your map, dimly — but the dungeon can change while you are not looking.'),
            h('li', {}, 'Every pulse is a noise. Louder pulses carry further. The noise meter shows how loud you are.'),
            h('li', {}, 'Stones land with a crack that pulls creatures away from you.'),
            h('li', {}, 'Screams and class abilities have limited charges per floor. Health does not come back between floors — only chests heal.'),
            h('li', {}, 'Find the key, open the sealed door, and take the stairs down. Deeper floors break the key into fragments: join them in order at the door (ring first, teeth last, every tab in the next notch).'),
            h('li', {}, 'Each floor has a time limit. When it runs out the dungeon collapses: watch for falling-rock shadows.'),
            h('li', {}, 'A ruby or emerald hides on one floor. Escape with it for +2500, but it hums, and creatures hear you from further away.'),
            h('li', {}, 'At the very bottom, remember her name.'),
          ),
          h('h3', {}, 'What hunts you'),
          h('ul', { class: 'rules' },
            h('li', {}, h('b', { class: 'c-sonar' }, 'Listener'), ' — blind. Hunts sound. Distract it.'),
            h('li', {}, h('b', { class: 'c-gold' }, 'Stalker'), ' — patrols and sees in a cone. Break line of sight.'),
            h('li', {}, h('b', { class: 'c-danger' }, 'Screamer'), ' — if it notices you, it shrieks and everything comes.'),
            h('li', {}, h('b', { class: 'c-gold' }, 'Mimic'), ' — looks exactly like a chest. Real chests show an [E] prompt.'),
            h('li', {}, h('b', {}, 'Skitterlings'), ' — fast packs that hear footsteps, but give up quickly.'),
            h('li', {}, h('b', { class: 'c-danger' }, 'Warden'), ' — sends its own sonar pulses. Don\'t let the red ring find you.'),
          ),
          h('p', { class: 'dim' }, 'Above a creature: ? = investigating, ! = hunting you. Red arrows at the screen edge point to revealed creatures off-screen.'),
        ),
      ),
      h('div', { class: 'screen-actions' }, this.button('Got it', () => game.ui.show('mainMenu'), 'btn-primary')),
    );
  }
}

export class Records extends Screen {
  constructor(root, game) {
    super(root, game, 'records', 'overlay-screen wide');
    this._table = h('tbody');
    this._ach = h('div', { class: 'ach-list' });
    this.el.append(
      h('h2', { class: 'screen-title' }, 'Records'),
      h('p', { class: 'screen-sub' }, 'Top 10 runs on this device. This leaderboard is stored locally in your browser — it is not online.'),
      h('table', { class: 'leaderboard' },
        h('thead', {}, h('tr', {}, ['#', 'Score', 'Floors', 'Class', 'Time', 'Date', ''].map(t => h('th', {}, t)))),
        this._table),
      h('h3', {}, 'Achievements'),
      this._ach,
      h('div', { class: 'screen-actions' }, this.button('Back', () => game.ui.show('mainMenu'), 'btn-primary')),
    );
  }

  onShow() {
    clear(this._table);
    const runs = this.game.score.getLeaderboard();
    if (!runs.length) {
      this._table.append(h('tr', {}, h('td', { colspan: 7, class: 'dim' }, 'No runs yet. The dungeon is waiting.')));
    }
    runs.forEach((r, i) => {
      this._table.append(h('tr', {},
        h('td', {}, i + 1), h('td', {}, r.score), h('td', {}, r.floors),
        h('td', {}, r.selectedClass), h('td', {}, formatTime(r.seconds || 0)),
        h('td', {}, r.date ? new Date(r.date).toLocaleDateString() : '-'),
        h('td', {}, (r.won ? '★' : '') + (r.daily ? ' daily' : ''))));
    });
    clear(this._ach);
    for (const a of this.game.score.getAchievements()) {
      this._ach.append(h('div', { class: `ach ${a.unlocked ? 'unlocked' : 'locked'}` },
        h('b', {}, a.unlocked ? a.name : '???'), h('span', {}, a.desc)));
    }
  }
}

export class Credits extends Screen {
  constructor(root, game) {
    super(root, game, 'credits', 'overlay-screen');
    this.el.append(
      h('h2', { class: 'screen-title' }, 'Credits'),
      h('div', { class: 'credits' },
        STORY.credits.map(l => h('p', {}, l)),
        h('h3', {}, 'Team'),
        h('p', {}, 'Developer 1 — Core gameplay & world'),
        h('p', {}, 'Developer 2 — Experience, interface & audio'),
        h('h3', {}, 'Built with'),
        h('p', {}, 'HTML5 Canvas · Web Audio API · Vanilla JavaScript'),
      ),
      h('div', { class: 'screen-actions' }, this.button('Back', () => game.ui.show('mainMenu'), 'btn-primary')),
    );
  }
}
