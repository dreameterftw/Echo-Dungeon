// ============================================================
// ECHO DUNGEON — StateManager
// ============================================================

export const GAME_STATE = {
  LOADING:          'LOADING',
  MENU:             'MENU',
  TUTORIAL:         'TUTORIAL',
  CLASS_SELECT:     'CLASS_SELECT',
  FLOOR_TRANSITION: 'FLOOR_TRANSITION',
  PLAYING:          'PLAYING',
  PAUSED:           'PAUSED',
  GAME_OVER:        'GAME_OVER',
  VICTORY:          'VICTORY',
  SETTINGS:         'SETTINGS',
  CREDITS:          'CREDITS',
  LEADERBOARD:      'LEADERBOARD',
};

export class StateManager {
  constructor() {
    this._state    = GAME_STATE.LOADING;
    this._prev     = null;
    this._listeners = {};
  }

  get current() { return this._state; }
  get previous() { return this._prev; }

  is(state) { return this._state === state; }

  transition(newState) {
    if (this._state === newState) return;
    const old = this._state;
    this._prev  = old;
    this._state = newState;
    this._emit(old, newState);
  }

  on(event, cb) {
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(cb);
  }

  off(event, cb) {
    if (!this._listeners[event]) return;
    this._listeners[event] = this._listeners[event].filter(f => f !== cb);
  }

  _emit(from, to) {
    const key = `${from}->${to}`;
    (this._listeners[key] || []).forEach(cb => cb(from, to));
    (this._listeners['*']  || []).forEach(cb => cb(from, to));
  }
}
