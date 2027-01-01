// Player controls: which keys do what (remappable, three keys per action), and where the
// on-screen touch buttons sit (side, height, size, order). Saved in localStorage.

export const ACTIONS = [
  ['left', 'Turn left'], ['right', 'Turn right'], ['up', 'Climb'], ['down', 'Dive'],
  ['boost', 'Boost'], ['map', 'Map'], ['pause', 'Pause'],
];
const DEFAULT_KEYS = {
  left: ['ArrowLeft', 'KeyA', ''], right: ['ArrowRight', 'KeyD', ''],
  up: ['ArrowUp', 'KeyW', 'Space'], down: ['ArrowDown', 'KeyS', 'ShiftLeft'],
  boost: ['KeyE', 'ControlLeft', 'ControlRight'], map: ['KeyM', '', ''], pause: ['KeyP', '', ''],
};
// show: auto (there when you play by touch, gone when you use keys, mouse or a controller) | always | never; layout: pad (a thumb stick) | buttons;
// preset: the ready-made layout (layout.js, PRESETS); mine: the player's own arrangement, kept while a ready-made one is in use
const DEFAULT_TOUCH = { v: 2, show: 'auto', preset: 'console', mine: null, layout: 'pad', side: 'right', pos: null, size: 100, order: 'up', places: null };   // pos null: the layout's own spot; places: what the player has moved (layout.js)
// other hotkeys that stay fixed (a key bound to an action stops doing these)
export const FIXED_KEYS = { KeyF: 'stats', KeyV: 'sound', KeyT: 'tone mapping', KeyB: 'bird', KeyR: 'weather', KeyN: 'time of day', KeyZ: 'zoom in', KeyX: 'zoom out', KeyO: 'settings', KeyC: 'camera view', KeyQ: 'call something', KeyL: 'stuck? reset to the route', KeyY: 'HDR look', KeyI: 'photo mode', KeyH: 'help (paused)' };

const clone = (o) => JSON.parse(JSON.stringify(o));
let keys = clone(DEFAULT_KEYS), touch = { ...DEFAULT_TOUCH };
try {
  const s = JSON.parse(localStorage.getItem('gw-controls') || 'null');
  if (s && s.keys) for (const [a] of ACTIONS) if (Array.isArray(s.keys[a])) keys[a] = [0, 1, 2].map((i) => s.keys[a][i] || '');
  if (s && s.touch) { touch = { ...DEFAULT_TOUCH, ...s.touch, v: 2 }; if (!s.touch.preset) touch.preset = touch.layout === 'buttons' ? 'drag' : 'console'; if (s.touch.v !== 2) touch.show = s.touch.show === 'never' ? 'never' : 'auto'; }
} catch (e) { /* storage unavailable */ }
const save = () => { try { localStorage.setItem('gw-controls', JSON.stringify({ keys, touch })); } catch (e) { /* storage unavailable */ } };
const listeners = new Set();
const changed = () => { save(); for (const f of listeners) f(); };

export const controls = {
  keys: () => keys,
  touch: () => touch,
  onChange: (f) => listeners.add(f),
  // is this action held, given the set of pressed key codes?
  held: (action, pressed) => keys[action].some((c) => c && pressed.has(c)),
  is: (action, code) => !!code && keys[action].includes(code),
  // bind a key to one slot; the key is taken away from any other action first
  bind(action, slot, code) {
    if (code) for (const [a] of ACTIONS) keys[a] = keys[a].map((c) => (c === code ? '' : c));
    keys[action][slot] = code || '';
    changed();
  },
  // a ready-made layout; one the player has arranged by hand is put aside as 'mine', to come back to
  setPreset(id) {
    if (id === 'mine') { if (touch.places || !touch.mine) return; Object.assign(touch, clone(touch.mine), { mine: null }); changed(); return; }
    if (touch.places) touch.mine = clone({ preset: touch.preset, layout: touch.layout, side: touch.side, places: touch.places });
    touch.preset = id; touch.layout = id === 'drag' ? 'buttons' : 'pad'; touch.places = null; touch.pos = null;
    changed();
  },
  setTouch(k, v) {
    touch[k] = v;
    // the other thumb: the thumb's controls start from that side's own spots again (the radar and the rest stay where they were put)
    if (k === 'side' && touch.places) { for (const g of Object.keys(touch.places)) if (g.includes('-')) delete touch.places[g]; else { delete touch.places[g].cam; if (!Object.keys(touch.places[g]).length) delete touch.places[g]; } if (!Object.keys(touch.places).length) touch.places = null; }
    changed();
  },
  refresh: () => { for (const f of listeners) f(); },
  reset() { keys = clone(DEFAULT_KEYS); touch = { ...DEFAULT_TOUCH }; changed(); },
  label: (action) => keys[action].filter(Boolean).map(keyName).join(' / ') || 'unbound',
};

export function keyName(code) {
  if (!code) return '—';
  const m = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift',
    ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', Enter: 'Enter', Tab: 'Tab', Backquote: '`',
    Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' };
  if (m[code]) return m[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}

// place the three touch buttons (#alt) as set
export function applyTouchLayout(el, mode) {
  const on = touch.show === 'always' || (touch.show === 'auto' && (mode === 'touch' || document.body.classList.contains('le-on'))), D = document.body.dataset; D.ctl = on ? 'on' : 'off'; D.input = mode; D.layout = touch.layout; D.hand = touch.side; D.stick = { retro: 'cross', float: 'float' }[touch.preset] || 'round';
  const t = touch, s = t.size / 100;
  el.style.left = t.side === 'left' ? 'max(14px, env(safe-area-inset-left))' : 'auto';
  el.style.right = t.side === 'left' ? 'auto' : 'max(14px, env(safe-area-inset-right))';
  if (t.pos == null) { el.style.top = el.style.bottom = el.style.transform = ''; }
  else { el.style.bottom = 'auto'; el.style.top = `${t.pos}%`; el.style.transform = `translateY(-${t.pos}%)`; }
  document.body.style.setProperty('--k', s.toFixed(2));
  const up = el.querySelector('#alt-up'), dn = el.querySelector('#alt-down'), bo = el.querySelector('#boost');
  const order = t.order === 'down' ? [dn, bo, up] : t.order === 'boost' ? [bo, up, dn] : [up, bo, dn];
  for (const b of order) el.append(b);
  for (const [b, a] of [[up, 'up'], [dn, 'down'], [bo, 'boost']]) b.title = `${a === 'up' ? 'Climb' : a === 'down' ? 'Dive' : 'Boost'} (${controls.label(a)})`;
}
