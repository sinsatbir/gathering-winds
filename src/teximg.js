// Pictures that must not go missing. A plain image request is made once: if the connection drops for a
// moment, or the page's pass to its files has just run out, the picture stays black for the whole flight.
// Here each picture is fetched, tried again with growing pauses (and at once when the connection or the
// tab comes back), kept on this computer by blobcache.js, and shown as a calm neutral colour until it arrives.
import * as THREE from 'three';

export const pics = { want: 0, got: 0, tries: 0, last: '' };       // for the [F] stats line
const PAUSE = [0.6, 1.5, 3, 6, 10, 15, 20, 30], waiting = new Set(), made = new Map();
const wake = () => { for (const f of [...waiting]) f(); };
if (typeof window !== 'undefined') { addEventListener('online', wake); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); }); }
const pause = (n) => new Promise((ok) => { let t; const go = () => { clearTimeout(t); waiting.delete(go); ok(); }; t = setTimeout(go, PAUSE[Math.min(n, PAUSE.length - 1)] * 1000); waiting.add(go); });

// the file itself: resolves with a Blob, however long it takes (gives up only when the server says there is no such file)
export async function fetchBlob(url, tries = 60) {
  for (let n = 0; ; n++) {
    const stop = new AbortController(); let t = setTimeout(() => stop.abort(), 40000);      // a request that goes silent counts as a failure; a slow one that is still arriving is left to finish
    try {
      const r = await fetch(url, n ? { cache: 'reload', signal: stop.signal } : { signal: stop.signal });
      if (!r.ok) throw Object.assign(new Error(`${r.status}`), { status: r.status });
      let b; if (r.body && r.body.getReader) { const rd = r.body.getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); clearTimeout(t); if (done) break; t = setTimeout(() => stop.abort(), 40000); parts.push(value); } b = new Blob(parts, { type: r.headers.get('content-type') || '' }); } else b = await r.blob();
      if (!b.size) throw new Error('empty'); return b;
    } catch (e) { pics.tries++; pics.last = `${url.split('/').pop().split('?')[0].slice(0, 24)} ${e.status || e.name || ''}`; if (n + 1 >= tries || (e.status === 404 && n >= 3)) throw e; } finally { clearTimeout(t); }
    await pause(n);
  }
}
// a texture that is usable at once (one neutral pixel) and becomes the picture when it is in.
// opt: neutral [r,g,b,a], flipY, wrap, aniso, onLoad(texture), onSlow() (after the third failure), share
export function loadTex(url, opt = {}) {
  if (opt.share !== false && made.has(url)) return made.get(url);
  const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'), n = opt.neutral || [128, 128, 128, 255]; x.fillStyle = `rgba(${n[0]},${n[1]},${n[2]},${(n[3] ?? 255) / 255})`; x.fillRect(0, 0, 1, 1);
  const t = new THREE.Texture(c), flip = opt.flipY !== false; t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.premultiplyAlpha = false; t.anisotropy = opt.aniso || 1; if (opt.wrap !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  if (opt.share !== false) made.set(url, t);
  pics.want++; const slow = opt.onSlow ? setTimeout(opt.onSlow, 12000) : 0;
  (async () => {
    for (let n = 0; n < 4; n++) {
      const blob = await fetchBlob(url);
      try {
        const bmp = await createImageBitmap(blob, { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        t.dispose(); t.image = bmp; t.needsUpdate = true; pics.got++; clearTimeout(slow); if (opt.onLoad) opt.onLoad(t); return;
      } catch (e) { if (globalThis.__gwForget) await globalThis.__gwForget(url); await pause(n); }     // a damaged copy: drop it and fetch again
    }
  })().catch(() => { clearTimeout(slow); if (opt.onSlow) opt.onSlow(); });
  return t;
}
// a picture's address with the build's mark for it, so a changed picture is never taken from the old copy
export const stamped = (url) => { const v = (typeof __TEXV__ !== 'undefined' && __TEXV__[url.replace(/^\.?\//, '')]) || ''; return v ? `${url}?v=${v}` : url; };
