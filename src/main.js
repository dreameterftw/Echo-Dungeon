// ============================================================
// ECHO DUNGEON — Entry point
// Canvas setup, responsive scaling, audio unlock, boot.
// ============================================================
import { CONFIG } from './config.js';
import { Game }   from './game.js';

const canvas = document.getElementById('gameCanvas');
canvas.width  = CONFIG.INTERNAL_WIDTH;
canvas.height = CONFIG.INTERNAL_HEIGHT;

const loadingBar    = document.getElementById('loadingBar');
const loadingScreen = document.getElementById('loadingScreen');
const setProgress = (p) => { if (loadingBar) loadingBar.style.width = `${Math.round(p * 100)}%`; };

/** Integer scaling when it doesn't waste much of the screen, otherwise fit. */
function resize(game) {
  const vw = window.innerWidth, vh = window.innerHeight;
  const fit = Math.min(vw / CONFIG.INTERNAL_WIDTH, vh / CONFIG.INTERNAL_HEIGHT);
  const int = Math.floor(fit);
  const scale = (int >= 1 && int / fit > 0.85) ? int : fit;
  const w = Math.floor(CONFIG.INTERNAL_WIDTH * scale);
  const h = Math.floor(CONFIG.INTERNAL_HEIGHT * scale);
  canvas.style.width  = `${w}px`;
  canvas.style.height = `${h}px`;

  // HUD sits exactly over the canvas so it never covers the letterbox
  const hud = game?.ui?.hud?.el;
  if (hud) {
    Object.assign(hud.style, {
      left: `${Math.floor((vw - w) / 2)}px`, top: `${Math.floor((vh - h) / 2)}px`,
      width: `${w}px`, height: `${h}px`,
    });
    hud.style.setProperty('--hud-scale', String(Math.max(0.75, Math.min(1.6, scale / 2.5))));
  }
  document.body.classList.toggle('portrait', vh > vw);
}

function boot() {
  setProgress(0.3);
  let game;
  try {
    game = new Game(canvas);
  } catch (err) {
    console.error('[Echo Dungeon] failed to start', err);
    const tip = document.querySelector('.loading-tip');
    if (tip) tip.textContent = 'Something went wrong starting the game. Please reload.';
    return;
  }
  window.__echo = game;   // handy for debugging in the console
  setProgress(0.8);

  resize(game);
  window.addEventListener('resize', () => resize(game));
  window.addEventListener('orientationchange', () => setTimeout(() => resize(game), 200));

  // Web Audio may only start after a user gesture
  const unlockAudio = () => {
    game.audio.init().catch(() => {});
    game.audio.resume();
  };
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev =>
    window.addEventListener(ev, unlockAudio, { passive: true }));

  // Block page scroll/zoom gestures during play
  document.addEventListener('touchmove', (e) => {
    if (e.target.closest && e.target.closest('.screen.scrollable')) return;
    e.preventDefault();
  }, { passive: false });

  game.start();
  setProgress(1);
  setTimeout(() => {
    loadingScreen?.classList.add('fade-out');
    setTimeout(() => loadingScreen?.remove(), 900);
  }, 250);
}

window.addEventListener('error', (e) => console.error('[Echo Dungeon]', e.message));
window.addEventListener('unhandledrejection', (e) => console.warn('[Echo Dungeon] promise', e.reason));

// Offline support (skipped on localhost so development never serves stale files)
if ('serviceWorker' in navigator && location.protocol === 'https:' &&
    !['localhost', '127.0.0.1'].includes(location.hostname)) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

boot();
