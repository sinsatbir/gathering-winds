// Keep the big downloads on this computer: the page's large files (aerial photo packs, 3D city
// bundles, bird models, photos) live in the artifact's asset store under /_blob/<id>, and an id never
// changes its content, so every whole-file GET of one is answered from Cache Storage when it is
// there and saved to it when it is not. The next visit loads them from disk instead of the network.
// (Anything else, partial (Range) requests, and browsers without Cache Storage go to the network as before.)
const NAME = 'gw-blobs-v1';
// Every file of the game (maps, birds, sounds, scenes) is asked for again a few times when the connection
// drops or the server is busy, instead of being missing for the whole flight. A plain "no such file" is final.
if (typeof window !== 'undefined' && window.fetch && !window.__gwRetry) {
  window.__gwRetry = true;
  const raw = window.fetch.bind(window), WAIT = [400, 1200, 3000, 6000];
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input && input.url) || '', method = (init && init.method) || (input && input.method) || 'GET', sig = (init && init.signal) || (input && input.signal);
    if (method !== 'GET' || !/(^|\/)(data|_blob|assets)\//.test(url)) return raw(input, init);
    for (let n = 0; ; n++) {
      let r, err;
      try { r = await raw(input, init); if (r.ok || ![401, 403, 408, 425, 429].includes(r.status) && r.status < 500) return r; } catch (e) { err = e; }
      if (n >= WAIT.length || (sig && sig.aborted)) { if (err) throw err; return r; }
      await new Promise((ok) => setTimeout(ok, WAIT[n]));
    }
  };
}
if (typeof window !== 'undefined' && typeof caches !== 'undefined' && window.fetch && !window.__gwBlobCache) {
  window.__gwBlobCache = true;
  const net = window.fetch.bind(window);
  const store = caches.open(NAME).catch(() => null);
  window.__gwForget = async (url) => { try { const c = await store; if (c) await c.delete(new URL(url, location.href).href); } catch (e) { /* nothing kept */ } };
  window.fetch = async (input, init) => {
    try {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input && input.url;
      const method = (init && init.method) || (input && input.method) || 'GET';
      const h = init && init.headers;
      const ranged = h && (h.Range || h.range || (h.get && h.get('Range')));
      if (!url || method !== 'GET' || ranged || !/\/_blob\/[0-9a-f]{16,}|\/?data\/\w+\/textures\/[^?]+\?v=[0-9a-f]{10}/.test(url)) return net(input, init);
      const c = await store;
      if (!c) return net(input, init);
      const key = new URL(url, location.href).href;
      const hit = await c.match(key);
      if (hit) { window.__gwBlobHits = (window.__gwBlobHits || 0) + 1; return hit; }
      const r = await net(input, init);
      if (r.ok && r.status === 200) c.put(key, r.clone()).catch(() => {});
      return r;
    } catch (e) { return net(input, init); }
  };
}
