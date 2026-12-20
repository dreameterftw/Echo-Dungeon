// ============================================================
// ECHO DUNGEON — tiny DOM helpers for the UI layer
// ============================================================

/**
 * h('button', { class: 'btn', onclick: fn }, 'Play')
 * Children may be strings, nodes, arrays or null.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  appendChildren(el, children);
  return el;
}

function appendChildren(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/** Base class for full-screen overlay screens */
export class Screen {
  constructor(root, game, id, extraClass = '') {
    this.game = game;
    this.el = h('section', { class: `screen ${extraClass} hidden`, id, role: 'dialog', 'aria-label': id });
    root.appendChild(this.el);
  }

  show(data) {
    this.el.classList.remove('hidden');
    this.onShow?.(data);
    // Focus the first button for keyboard players
    requestAnimationFrame(() => {
      const first = this.el.querySelector('[data-autofocus]') || this.el.querySelector('button:not([disabled])');
      if (first && !this.game.input?.usingTouch) first.focus({ preventScroll: true });
    });
  }

  hide() {
    this.el.classList.add('hidden');
    this.onHide?.();
  }

  get visible() { return !this.el.classList.contains('hidden'); }

  /** Standard menu button that plays UI sounds */
  button(label, onClick, cls = '') {
    return h('button', {
      class: `btn ${cls}`,
      onclick: () => { this.game.audio?.playMenuConfirm(); onClick(); },
      onmouseenter: () => this.game.audio?.playMenuSelect(),
    }, label);
  }
}

export function formatTime(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
