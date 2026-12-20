// ============================================================
// ECHO DUNGEON — Procedural pixel sprites for creatures
// Each sprite is an array of strings; each char maps to a colour.
// Built once into offscreen canvases and cached.
// ============================================================

const cache = new Map();

/**
 * Build (or fetch) a sprite strip: frames laid out horizontally.
 * @param {string} key cache key
 * @param {string[][]} frames list of frames (each a list of rows)
 * @param {object} palette char -> css colour
 */
export function spriteStrip(key, frames, palette) {
  if (cache.has(key)) return cache.get(key);
  const h = frames[0].length;
  const w = Math.max(...frames[0].map(r => r.length));
  const c = document.createElement('canvas');
  c.width = w * frames.length; c.height = h;
  const g = c.getContext('2d');
  frames.forEach((rows, f) => {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const col = palette[row[x]];
        if (!col) continue;
        g.fillStyle = col;
        g.fillRect(f * w + x, y, 1, 1);
      }
    });
  });
  const strip = { canvas: c, w, h, frames: frames.length };
  cache.set(key, strip);
  return strip;
}

/** Draw frame `f` of a strip centred at (x, y) with feet at y + footOffset */
export function drawFrame(ctx, strip, f, x, y, { flip = false, footOffset = 6 } = {}) {
  const dx = Math.round(x - strip.w / 2);
  const dy = Math.round(y + footOffset - strip.h);
  if (flip) {
    ctx.save();
    ctx.translate(Math.round(x) * 2, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(strip.canvas, f * strip.w, 0, strip.w, strip.h, dx, dy, strip.w, strip.h);
    ctx.restore();
  } else {
    ctx.drawImage(strip.canvas, f * strip.w, 0, strip.w, strip.h, dx, dy, strip.w, strip.h);
  }
}

// ── Listener: blind, hunched, huge ear-fins, no eyes ────────
export const LISTENER_FRAMES = [
  [
    '..kk......kk..',
    '.kEEk....kEEk.',
    '.kEeEkkkkEeEk.',
    '..kEbbbbbbEk..',
    '...kbBBBBbk...',
    '..kbBBBBBBbk..',
    '..kbBmmmmBbk..',
    '..kbBBttBBbk..',
    '...kbbbbbbk...',
    '..kb.kbbk.bk..',
    '.kk..k..k..kk.',
  ],
  [
    '.kk........kk.',
    'kEEk......kEEk',
    'kEeEkkkkkkEeEk',
    '.kEEbbbbbbEEk.',
    '...kbBBBBbk...',
    '..kbBBBBBBbk..',
    '..kbBmmmmBbk..',
    '..kbBBttBBbk..',
    '...kbbbbbbk...',
    '..kbk.bb.kbk..',
    '..kk..kk..kk..',
  ],
];
export const LISTENER_PAL = {
  k: '#05080C', E: '#2E8FA3', e: '#7FF0FF', b: '#2A4650', B: '#4D727D', m: '#0B1114', t: '#C9D6D9',
};
export const LISTENER_PAL_HUNT = {
  ...LISTENER_PAL, E: '#A33A44', e: '#FF9AA2', b: '#5A2A30', B: '#8A4048',
};

// ── Stalker: tall, lanky, claws; eye drawn separately ───────
export const STALKER_FRAMES = [
  [
    '....kkkk....',
    '...kSSSSk...',
    '..kSSSSSSk..',
    '..kSSSSSSk..',
    '..kSSSSSSk..',
    '...kSSSSk...',
    '..kkSDDSkk..',
    '.kSkSDDSkSk.',
    '.kSkSDDSkSk.',
    'kc.kSDDSk.ck',
    'kc.kSSSSk.ck',
    '...kSSSSk...',
    '...kS..Sk...',
    '...kS..Sk...',
    '..kkS..Skk..',
    '..kk....kk..',
  ],
  [
    '....kkkk....',
    '...kSSSSk...',
    '..kSSSSSSk..',
    '..kSSSSSSk..',
    '..kSSSSSSk..',
    '...kSSSSk...',
    '..kkSDDSkk..',
    '.kSkSDDSkSk.',
    '.kSkSDDSkSk.',
    'kc.kSDDSk.ck',
    'kc.kSSSSk.ck',
    '...kSSSSk...',
    '...kS.kS....',
    '..kS..kS....',
    '..kS...kSk..',
    '.kk.....kk..',
  ],
];
export const STALKER_PAL      = { k: '#06040A', S: '#4A3366', D: '#2E1F42', c: '#B7A6D6' };
export const STALKER_PAL_HUNT = { k: '#0A0304', S: '#7A2E3A', D: '#4A1820', c: '#FFB3B3' };

// ── Screamer: bloated sac, tiny eyes, gaping mouth ──────────
export const SCREAMER_FRAMES = [
  [
    '....kkkkkk....',
    '..kkRRRRRRkk..',
    '.kRRrRRRRrRRk.',
    'kRRRRRRRRRRRRk',
    'kRRRRRRRRRRRRk',
    'kRRRRkkkkRRRRk',
    'kRRRkmmmmkRRRk',
    'kRRRRkkkkRRRRk',
    '.kRRRRRRRRRRk.',
    '..kkRRRRRRkk..',
    '...k.k..k.k...',
  ],
  [
    '...kkkkkkkk...',
    '.kkRRRRRRRRkk.',
    'kRRRrRRRRrRRRk',
    'kRRRRkkkkRRRRk',
    'kRRRkmmmmkRRRk',
    'kRRkmmTTmmkRRk',
    'kRRkmTTTTmkRRk',
    'kRRkmmTTmmkRRk',
    'kRRRkmmmmkRRRk',
    '.kkRRkkkkRRkk.',
    '..k.k....k.k..',
  ],
];
export const SCREAMER_PAL = { k: '#0A0506', R: '#5A2A2E', r: '#FF5C66', m: '#140608', T: '#E34B55' };
export const SCREAMER_PAL_ALERT = { ...SCREAMER_PAL, R: '#9A3A42' };

// ── Mimic: a chest. Until it isn't. ─────────────────────────
export const MIMIC_FRAMES = [
  [ // disguised (closed) — identical to a supply chest
    '..............',
    '..............',
    '.kkkkkkkkkkkk.',
    '.kLLLLLLLLLLk.',
    '.kMLLLLLLLLMk.',
    '.kMLLLggLLLMk.',
    '.kkkkkggkkkkk.',
    '.kMBBBggBBBMk.',
    '.kMBBBBBBBBMk.',
    '.kMBBBBBBBBMk.',
    '.kkkkkkkkkkkk.',
    '..............',
  ],
  [ // open — teeth and tongue
    '.kkkkkkkkkkkk.',
    '.kLLLLLLLLLLk.',
    '.kMLLLLLLLLMk.',
    '.kkwkwkwkwkwk.',
    '.krrrrrrrrrrk.',
    '.krrrttrrrrrk.',
    '.krrrrtttrrrk.',
    '.kkwkwkwkwkwk.',
    '.kMBBBBBBBBMk.',
    '.kMBBBBBBBBMk.',
    '.kkkkkkkkkkkk.',
    '..k........k..',
  ],
];
export const MIMIC_PAL = {
  k: '#05070B', L: '#6E4823', M: '#8A8F99', B: '#4A2F14', g: '#F5C842',
  w: '#E8E2D0', r: '#5A0F18', t: '#C2405A',
};

// ── Skitterling: tiny, fast, hunts in packs ─────────────────
export const SKITTER_FRAMES = [
  [
    '.k....k.',
    '..kKKk..',
    'kkKeeKkk',
    '..KKKK..',
    '.k.KK.k.',
    'k......k',
  ],
  [
    'k......k',
    '..kKKk..',
    '.kKeeKk.',
    'k.KKKK.k',
    '..kKKk..',
    '.k....k.',
  ],
];
export const SKITTER_PAL      = { k: '#0A0C08', K: '#4F5A2E', e: '#D8F27A' };
export const SKITTER_PAL_HUNT = { k: '#0A0C08', K: '#7A3A2A', e: '#FF8A6A' };

// ── Warden: armoured guard with a sonar horn ────────────────
export const WARDEN_FRAMES = [
  [
    '.....kkkk.....',
    '....kAAAAk....',
    '...kAAhhAAk...',
    '...kAhHHhAk...',
    '...kAAhhAAk...',
    '..kkAAAAAAkk..',
    '.kPkAAAAAAkPk.',
    '.kPkAPPPPAkPk.',
    'kPPkAPPPPAkPPk',
    'kPPkAAAAAAkPPk',
    '.kkkAAAAAAkkk.',
    '...kAAAAAAk...',
    '...kAk..kAk...',
    '...kAk..kAk...',
    '..kkAk..kAkk..',
    '..kkk....kkk..',
  ],
  [
    '.....kkkk.....',
    '....kAAAAk....',
    '...kAAhhAAk...',
    '...kAhHHhAk...',
    '...kAAhhAAk...',
    '..kkAAAAAAkk..',
    '.kPkAAAAAAkPk.',
    '.kPkAPPPPAkPk.',
    'kPPkAPPPPAkPPk',
    'kPPkAAAAAAkPPk',
    '.kkkAAAAAAkkk.',
    '...kAAAAAAk...',
    '...kAk.kAk....',
    '..kAk...kAk...',
    '..kAkk...kAk..',
    '.kkk......kkk.',
  ],
];
export const WARDEN_PAL      = { k: '#05070A', A: '#3C4652', P: '#5A6672', h: '#B86A2A', H: '#FFB15C' };
export const WARDEN_PAL_HUNT = { ...WARDEN_PAL, A: '#5A2F34', P: '#7A4048', H: '#FF5C66' };
