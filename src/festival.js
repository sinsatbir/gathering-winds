// Which celebration is on over Hong Kong: by the calendar of this computer, or as chosen in Settings > World. New Year: 1 to 7 January 2027. Lunar New Year (the Goat): 6 February 2027,
// from the evening before to the end of its first week. (?festival=lunar, newyear or off: for a look at another time)
export const FESTIVALS = [['auto', 'By the calendar'], ['newyear', 'New Year'], ['lunar', 'Lunar New Year'], ['off', 'Off']];
export const festivalMode = () => { let v = new URLSearchParams(location.search).get('festival'); if (!v) try { v = localStorage.getItem('gw-festival'); } catch (e) { /* storage unavailable */ } return FESTIVALS.some((f) => f[0] === v) ? v : 'auto'; };
let now = null;
export function festival() {
  if (now) return now.v; const m = festivalMode(); if (m !== 'auto') return (now = { v: m === 'off' ? null : m }).v; const d = new Date(), y = d.getFullYear(), k = d.getMonth() * 100 + d.getDate();
  return (now = { v: y !== 2027 ? null : k >= 1 && k <= 7 ? 'newyear' : k >= 105 && k <= 112 ? 'lunar' : null }).v;
}
