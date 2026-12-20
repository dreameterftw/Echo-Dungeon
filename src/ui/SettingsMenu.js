// ============================================================
// ECHO DUNGEON — Settings
// ============================================================
import { Screen, h } from './dom.js';

export class SettingsMenu extends Screen {
  constructor(root, game) {
    super(root, game, 'settings', 'overlay-screen');
    const a = game.audio, sc = game.score;

    const slider = (label, get, set) => {
      const val = h('span', { class: 'set-val' });
      const input = h('input', { type: 'range', min: 0, max: 100, step: 5 });
      input.addEventListener('input', () => { set(input.value / 100); val.textContent = input.value; });
      const row = h('label', { class: 'set-row' }, h('span', {}, label), input, val);
      row.refresh = () => { input.value = Math.round(get() * 100); val.textContent = input.value; };
      return row;
    };
    const toggle = (label, key, after) => {
      const input = h('input', { type: 'checkbox' });
      input.addEventListener('change', () => {
        sc.updateSettings({ [key]: input.checked });
        after?.();
        game.audio?.playMenuSelect();
      });
      const row = h('label', { class: 'set-row' }, h('span', {}, label), input);
      row.refresh = () => { input.checked = !!sc.settings[key]; };
      return row;
    };

    const colorSel = h('select', {},
      h('option', { value: 'default' }, 'Default (cyan / purple / red)'),
      h('option', { value: 'highContrast' }, 'High contrast (white / yellow / orange)'));
    colorSel.addEventListener('change', () => {
      sc.updateSettings({ pulseColorMode: colorSel.value });
      game.applySettings();
    });
    const colorRow = h('label', { class: 'set-row' }, h('span', {}, 'Pulse colours'), colorSel);
    colorRow.refresh = () => { colorSel.value = sc.settings.pulseColorMode; };

    const muteRow = (() => {
      const input = h('input', { type: 'checkbox' });
      input.addEventListener('change', () => { input.checked ? a.mute() : a.unmute(); a._saveSettings?.(); });
      const row = h('label', { class: 'set-row' }, h('span', {}, 'Mute all (M)'), input);
      row.refresh = () => { input.checked = a.isMuted; };
      return row;
    })();

    this._rows = [
      slider('Master volume',  () => a.masterVolume,  v => a.setMasterVolume(v)),
      slider('Effects volume', () => a.sfxVolume,     v => a.setSfxVolume(v)),
      slider('Ambient volume', () => a.ambientVolume, v => a.setAmbientVolume(v)),
      muteRow,
      toggle('Screen shake', 'shakeEnabled', () => game.applySettings()),
      toggle('Reduced visual effects', 'reducedEffects', () => game.applySettings()),
      colorRow,
      toggle('Show FPS', 'showFps'),
    ];

    const clearBtn = this.button('Clear local data', () => {
      if (confirm('Delete all local scores, achievements and daily results on this device?')) {
        sc.clearData();
        game.ui.hud.toast?.('Local data cleared');
      }
    }, 'btn-small btn-danger');

    this.el.append(
      h('h2', { class: 'screen-title' }, 'Settings'),
      h('div', { class: 'settings-list' }, this._rows),
      h('div', { class: 'screen-actions' },
        this.button('Back', () => this._back(), 'btn-primary'),
        clearBtn),
    );
  }

  onShow(data = {}) {
    this._backTo = data.back || 'mainMenu';
    for (const r of this._rows) r.refresh();
  }

  _back() {
    this.game.ui.show(this._backTo);
  }
}
