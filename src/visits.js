// Nameless play statistics for the maker (tools/feedback/Code.gs writes them into the same sheet as the feedback): that a visit took place,
// how long which map was flown, the country (from the clock's time zone, never from an address), and the kind of device. No name, no account,
// no lasting number: the visit's id is forgotten with the tab; only the day of the last visit is remembered, to count people rather than visits.
// Off in Settings > Feedback, and by itself off for browsers that ask not to be tracked. Only counted on the public page, not on a copy at home.
const get = (k, s = localStorage) => { try { return s.getItem(k); } catch (e) { return null; } }, put = (k, v, s = localStorage) => { try { if (v === null) s.removeItem(k); else s.setItem(k, v); } catch (e) { /* storage unavailable */ } };
const asked = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
// (for a few hours this choice shared its name with the speed numbers on the F key: sorted apart once, and whoever had said no keeps their no)
{ const old = get('gw-stats'); if (old) { if (old === 'off' && !get('gw-count')) put('gw-count', 'off'); if (old === 'on') put('gw-perf', 'on'); put('gw-stats', null); } }
export const visitsOn = () => (get('gw-count') ? get('gw-count') === 'on' : !asked());

const pick = (s, list) => (list.find(([re]) => re.test(s)) || [0, 'Other'])[1];
const system = (u) => pick(u, [[/android/i, 'Android'], [/iphone|ipad|ipod/i, 'iPhone or iPad'], [/windows/i, 'Windows'], [/cros/i, 'ChromeOS'], [/mac os/i, navigator.maxTouchPoints > 1 ? 'iPhone or iPad' : 'Mac'], [/linux/i, 'Linux']]);
const browser = (u) => pick(u, [[/FBAN|FBAV|Instagram|LinkedInApp/, 'Inside another app'], [/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]);
const source = () => { let h = ''; try { h = new URL(document.referrer).hostname.replace(/^(www|m|l|lm|out)\./, ''); } catch (e) { /* no referrer */ } if (!h || h === location.hostname) return 'Direct link'; return pick(h, [[/linkedin|lnkd/, 'LinkedIn'], [/facebook|fb\./, 'Facebook'], [/youtu/, 'YouTube'], [/instagram/, 'Instagram'], [/whatsapp/, 'WhatsApp'], [/^t\.co$|twitter|^x\.com$/, 'X'], [/google/, 'Google'], [/github/, 'GitHub'], [/reddit/, 'Reddit']]).replace('Other', h); };

// about: () => { map (its id), flying, birds, reached, device, quality, version }
export function countVisits(url, about) {
  const local = url.startsWith('http://localhost'); if (!url || (!local && (navigator.webdriver || !/\.github\.io$/.test(location.hostname)))) return null;
  const KEY = 'gw-visit', now = Date.now(); let v = null, sent = -1; try { v = JSON.parse(get(KEY, sessionStorage)); } catch (e) { /* none */ }
  if (!v || now - v.at > 1800e3) v = null;      // a change of map goes on with the same visit; after half an hour away it is a new one
  const begin = () => { const day = new Date().toLocaleDateString('en-CA'), was = get('gw-day'); v = { id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2), first: was !== day, fresh: !was, from: source(), maps: {}, birds: 0, reached: [], played: false, at: Date.now() }; put('gw-day', day); };
  const total = () => Object.values(v.maps).reduce((a, b) => a + b, 0), save = () => { v.at = Date.now(); put(KEY, JSON.stringify(v), sessionStorage); };
  const send = async (force) => {
    if (!visitsOn() || !v || (!force && total() - sent < 5)) return; sent = total(); save();
    const a = about(), zone = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } })();
    const go = (country) => { v.country = country; try { fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ t: 'visit', id: v.id, first: v.first, fresh: v.fresh, from: v.from, maps: v.maps, played: v.played, birds: v.birds, reached: v.reached.length, country, zone, lang: navigator.language, device: a.device, system: system(navigator.userAgent), browser: browser(navigator.userAgent), quality: a.quality, version: a.version }) }).catch(() => {}); } catch (e) { /* never in the way of the game */ } };
    if (v.country !== undefined) go(v.country); else import('./zones.js').then((m) => go(m.countryOf(zone)), () => go(''));
  };
  const start = () => { if (!visitsOn()) return; const old = !!v; if (!v) begin(); send(!old); }; start();
  let next = 60, n = 0; setInterval(() => {
    if (!v || document.hidden || !visitsOn()) return; const a = about(); if (!a.flying) return;
    v.maps[a.map] = (v.maps[a.map] || 0) + 1; v.birds = Math.max(v.birds, a.birds); if (a.reached && !v.reached.includes(a.map)) v.reached.push(a.map);
    if (!v.played) { v.played = true; send(true); } if (++n % 10 === 0) save(); if (n >= next) { next += 300; send(); }
  }, 1000);
  addEventListener('visibilitychange', () => { if (document.hidden) send(); }); addEventListener('pagehide', () => send());
  return { get: visitsOn, set: (on) => { put('gw-count', on ? 'on' : 'off'); if (on) start(); else { v = null; put('gw-day', null); put(KEY, null, sessionStorage); } } };
}
