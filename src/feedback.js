// Feedback from players (Settings > Feedback): a small form that writes one line into the maker's own Google Sheet, through a script that
// lives in that sheet (tools/feedback/Code.gs). Nothing is sent before the player presses Send.
export const FEEDBACK_URL = 'https://script.google.com/macros/s/AKfycbydOzOv5NhMyncBIsQeJXZauvUs99AMO61rf13TrNmchZ3mDLymdMeJFOPBIdDiETiC/exec';      // the web address of the script (while it is empty, the tab stays hidden and nothing is counted)

const el = (t, a = {}, ...c) => { const n = document.createElement(t); for (const k in a) { if (k === 'class') n.className = a[k]; else if (k.startsWith('on')) n.addEventListener(k.slice(2), a[k]); else if (a[k] !== false && a[k] != null) n.setAttribute(k, a[k] === true ? '' : a[k]); } n.append(...c.filter((x) => x != null)); return n; };
const KEEP = 'gw-feedback', MAX = 1500, KINDS = [['idea', 'An idea'], ['problem', 'A problem'], ['praise', 'Something I like'], ['other', 'Something else']];

// about: () => what goes along with the words ({ map, device, screen, quality, version })
export function feedbackForm(url, about) {
  let kept = {}; try { kept = JSON.parse(sessionStorage.getItem(KEEP)) || {}; } catch (e) { /* nothing kept */ }
  const d = { rating: kept.rating || 0, kind: kept.kind || 'idea', id: kept.id || '' }, keep = () => { try { sessionStorage.setItem(KEEP, JSON.stringify({ ...d, message: msg.value, name: name.value, email: mail.value })); } catch (e) { /* storage unavailable */ } };
  const newId = () => (d.id = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2))); if (!d.id) newId();

  const group = (label, cls, items, get, set) => { const box = el('div', { class: cls, role: 'radiogroup', 'aria-label': label }), bs = items.map(([v, face, aria]) => el('button', { type: 'button', role: 'radio', class: cls === 'stars' ? 'star' : 'chip', 'aria-label': aria, onclick: () => { set(v); sync(); keep(); } }, face));
    const sync = () => bs.forEach((b, i) => { const on = items[i][0] === get(); b.setAttribute('aria-checked', on); b.tabIndex = on || (!items.some((q) => q[0] === get()) && !i) ? 0 : -1; b.classList.toggle('lit', cls === 'stars' && items[i][0] <= get()); });
    box.addEventListener('keydown', (e) => { const s = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0; if (!s) return; e.preventDefault(); const i = Math.max(0, bs.indexOf(document.activeElement)), n = bs[(i + s + bs.length) % bs.length]; n.click(); n.focus(); });
    box.append(...bs); sync(); return { box, sync }; };
  const stars = group('How do you like the game?', 'stars', [1, 2, 3, 4, 5].map((n) => [n, '★', `${n} of 5`]), () => d.rating, (v) => { d.rating = v === d.rating ? 0 : v; });
  const kinds = group('What is it about?', 'chips', KINDS, () => d.kind, (v) => { d.kind = v; });
  const msg = el('textarea', { id: 'fb-msg', rows: 5, maxlength: MAX, placeholder: 'What did you like, what got in the way, what should come next?', oninput: () => { left.textContent = msg.value.length > MAX - 300 ? `${MAX - msg.value.length} characters left` : ''; say(''); keep(); } }), left = el('span', { class: 'sw-hint', 'aria-live': 'polite' });
  const name = el('input', { id: 'fb-name', type: 'text', maxlength: 60, autocomplete: 'name', oninput: () => keep() }), mail = el('input', { id: 'fb-mail', type: 'email', maxlength: 120, autocomplete: 'email', oninput: () => { say(''); keep(); } });
  const trap = el('input', { type: 'text', tabindex: -1, autocomplete: 'off', name: 'website' });      // people never see this one; what fills it in is a machine
  msg.value = kept.message || ''; name.value = kept.name || ''; mail.value = kept.email || '';
  const note = el('p', { class: 'fb-note', role: 'status' }), send = el('button', { type: 'submit', class: 'chip go' }, 'Send'), say = (t, bad) => { note.textContent = t; note.classList.toggle('bad', !!bad); };
  const thanks = el('div', { class: 'fb-thanks', hidden: true, tabindex: -1 }, el('h3', { class: 'help-h' }, 'Thank you'), el('p', { class: 'help-p' }, 'Your message has reached Satbir.'), el('button', { type: 'button', class: 'chip', onclick: () => { thanks.hidden = true; form.hidden = false; msg.focus(); } }, 'Write another'));

  const form = el('form', { class: 'fb', novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); const text = msg.value.trim();
    if (!text && !d.rating) { say('Give some stars or write a few words first.', true); msg.focus(); return; }
    if (mail.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.value.trim())) { say('This email address looks incomplete.', true); mail.focus(); return; }
    if (!navigator.onLine) { say('You are offline. Your words stay here until you can send them.', true); return; }
    send.disabled = true; send.textContent = 'Sending…'; say(''); const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
    try {      // (as plain text: the browser then sends it without asking the server for leave first, which Google's scripts can't give)
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ id: d.id, rating: d.rating, kind: d.kind, message: text, name: name.value.trim(), email: mail.value.trim(), website: trap.value, ...about() }), signal: stop.signal, redirect: 'follow', referrerPolicy: 'no-referrer' });
      const a = await r.json(); if (!a || !a.ok) throw new Error((a && a.why) || 'refused');
      d.rating = 0; newId(); msg.value = ''; left.textContent = ''; stars.sync(); keep(); form.hidden = true; thanks.hidden = false; thanks.focus();
    } catch (err) { say(err && err.message === 'busy' ? 'Many messages are coming in just now. Please try again a little later.' : 'It could not be sent. Your words are still here: please try again in a moment.', true); }
    clearTimeout(timer); send.disabled = false; send.textContent = 'Send';
  } },
    el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'How do you like the game?'), stars.box),
    el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'What is it about?'), kinds.box),
    el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'fb-msg' }, 'Your message'), msg, left),
    el('div', { class: 'two-up' }, el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'fb-name' }, 'Name (optional)'), name), el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'fb-mail' }, 'Email for an answer (optional)'), mail)),
    el('div', { class: 'fb-trap', 'aria-hidden': 'true' }, trap),
    el('p', { class: 'sw-intro' }, 'Goes to the maker of the game. With it go the map you are on, whether you play on a phone or a computer, the screen size, picture quality and game version.'),
    note, send);
  // the game's own keys stay out of it while someone types
  const box = el('div', {}, form, thanks); box.addEventListener('keydown', (e) => { if (e.code !== 'Escape') e.stopPropagation(); }); box.addEventListener('keyup', (e) => e.stopPropagation());
  return box;
}
