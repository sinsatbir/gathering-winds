// Which celebration is on: by the calendar of this computer, or, over Hong Kong, as chosen in Settings > World. New Year: five days before and after 1 January. Lunar New Year: from the
// evening before to the end of its first week. Christmas (Lapland): five days before and after the 25th. (?festival=lunar, newyear, christmas or off: for a look at another time)
export const FESTIVALS = [['auto', 'By the calendar'], ['newyear', 'New Year'], ['lunar', 'Lunar New Year'], ['off', 'Off']];
export const festivalMode = () => { let v = new URLSearchParams(location.search).get('festival'); if (!v) try { v = localStorage.getItem('gw-festival'); } catch (e) { /* storage unavailable */ } return FESTIVALS.some((f) => f[0] === v) ? v : 'auto'; };
const LUNAR_DAY = { 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3], 2031: [1, 23], 2032: [2, 11], 2033: [1, 31], 2034: [2, 19], 2035: [2, 8] };
const days = (d, y, m, n) => (new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(y, m - 1, n)) / 864e5;
// the year that is being wished for
export const newYear = () => { const d = new Date(); return d.getFullYear() + (d.getMonth() === 11 ? 1 : 0); };
export const christmas = () => { const f = new URLSearchParams(location.search).get('festival'); if (f) return f === 'christmas'; const d = new Date(); return Math.abs(Math.round(days(d, d.getFullYear(), 12, 25))) <= 5; };
let now = null;
export function festival() {
  if (now) return now.v; const m = festivalMode(); if (m !== 'auto') return (now = { v: m === 'off' ? null : m }).v; const d = new Date(), y = d.getFullYear(), L = LUNAR_DAY[y], n = L ? Math.round(days(d, y, ...L)) : 99;
  return (now = { v: Math.abs(Math.round(days(d, newYear(), 1, 1))) <= 5 ? 'newyear' : n >= -1 && n <= 6 ? 'lunar' : null }).v;
}
