// A picture that must not stay missing. An <img> asks once: if that one try fails or hangs, as happens on a phone while a whole map is
// coming in beside it, the picture is gone until the page is loaded again. This keeps asking: after a pause, when the connection
// comes back, when the page is looked at again, or when somebody wants it now (hurry).
const PAUSE = [1, 2, 5, 10, 20, 40], LIMIT = 30;      // seconds: between tries, and before a try counts as hung (longer each time: it may just be slow)
export function steadyPicture(url, onready, onmiss, priority = 'auto') {
  let done = false, n = 0, run = 0, coming = false, timer = 0, stop = null;
  async function go() {
    clearTimeout(timer); if (stop) stop.abort(); const id = ++run, my = stop = new AbortController(), late = setTimeout(() => my.abort(), LIMIT * (n + 1) * 1000); let src = ''; coming = false;
    try {
      // (from the second try on past the browser's own copy, which may be the broken one)
      const r = await fetch(url, { signal: my.signal, priority, cache: n ? 'reload' : 'default' }); if (!r.ok) throw new Error('HTTP ' + r.status); if (id !== run) return; coming = true;
      src = URL.createObjectURL(await r.blob()); const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = src; }); if (id !== run) { URL.revokeObjectURL(src); return; }
      done = true; removeEventListener('online', hurry); document.removeEventListener('visibilitychange', seen); onready(img);
    } catch (e) { if (src) URL.revokeObjectURL(src); if (id === run) { coming = false; if (!n && onmiss) onmiss(); timer = setTimeout(go, PAUSE[Math.min(n, PAUSE.length - 1)] * 1000); n++; } } finally { clearTimeout(late); }
  }
  // now, unless it is already on its way
  function hurry() { if (!done && !coming) { n = Math.max(1, n); go(); } }
  function seen() { if (!document.hidden) hurry(); }
  addEventListener('online', hurry); document.addEventListener('visibilitychange', seen); go();
  return { hurry };
}
