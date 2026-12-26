// What is kept between visits, in this browser only (localStorage): the flight you are on, one for each map, so that a refresh, a closed tab
// or a flat battery costs you nothing, and the stages you have finished, with your best. Nothing is sent anywhere.
//   { v, last: map flown last, flights: { map: flight }, done: { map: { n, birds, of, time } } }
const KEY = 'gw-progress', V = 1;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const read = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.v === V) return { flights: {}, done: {}, ...s }; } catch (e) { /* storage unavailable, or not ours */ } return { v: V, flights: {}, done: {} }; };
// (read again before each change: another tab may have saved a different map's flight meanwhile)
const change = (f) => { const s = read(); f(s); try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; } };

export const progressStore = {
  // the flight saved for a map, if it can still be flown: the map must have the same number of birds as then
  flight(map, total) {
    const f = read().flights[map]; if (!f || !Array.isArray(f.at) || f.at.length !== 4 || !f.at.every(num) || !num(f.t) || !Array.isArray(f.flock)) return null;
    if (total !== undefined && f.total !== total) return null; return f;
  },
  save: (map, f) => change((s) => { s.last = map; s.flights[map] = f; }),
  drop: (map) => change((s) => { delete s.flights[map]; }),
  began: (map) => change((s) => { s.last = map; }),
  finished: (map, { birds, of, time }) => change((s) => { delete s.flights[map]; const d = s.done[map] || { n: 0, birds: 0, time: Infinity }; s.last = map; s.done[map] = { n: d.n + 1, birds: Math.max(d.birds || 0, birds), of, time: Math.min(num(d.time) ? d.time : Infinity, time) }; }),
  done: (map) => read().done[map] || null,
  any: () => { const s = read(); return !!(Object.keys(s.flights).length || Object.keys(s.done).length); },
  forget() { try { localStorage.removeItem(KEY); } catch (e) { /* storage unavailable */ } },
  // one line for a map's card in Settings
  line(map) { const s = read(), f = s.flights[map], d = s.done[map]; return [d ? `✓ Flown, best ${d.birds} of ${d.of} birds` : '', f && num(f.u) ? `Saved at ${Math.round(f.u * 100)}%` : ''].filter(Boolean).join(' · '); },
};
