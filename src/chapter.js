// Which map is being flown: ?chapter=… in the address, else the map chosen last in this tab (in Settings, or with the
// Next stage button at the end of a map), else the first map.
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
let carried = null;
try { carried = sessionStorage.getItem('gw-chapter'); } catch (e) { /* storage unavailable */ }
// the very first time, First Flight: the short tutorial
let learned = false; try { learned = localStorage.getItem('gw-learned') === '1'; } catch (e) { /* storage unavailable */ }
export const learn = () => { try { localStorage.setItem('gw-learned', '1'); } catch (e) { /* storage unavailable */ } };
// (a map that no longer exists, from an old link or a saved session, falls back to the first map)
const KNOWN = ['school', 'kander', 'crater', 'normandy', 'wonders', 'lapland'];
const asked = (q && q.get('chapter')) || globalThis.__gwChapter || carried || (learned ? 'kander' : 'school');
export const CHAPTER = KNOWN.includes(asked) ? asked : 'kander';
if (asked !== CHAPTER) { try { sessionStorage.removeItem('gw-chapter'); } catch (e) { /* storage unavailable */ } }
export const DATA_CHAPTER = CHAPTER === 'school' ? 'kander' : CHAPTER;      // First Flight is a corner of the first map: nothing more to download
