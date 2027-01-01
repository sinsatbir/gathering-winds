// Which map is being flown: ?chapter=… in the address, else the map chosen last in this tab (in Settings, or with the
// Next stage button at the end of a map), else the map flown last on an earlier visit (progress.js), else the first map.
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
let carried = null;
try { carried = sessionStorage.getItem('gw-chapter'); } catch (e) { /* storage unavailable */ }
// the very first time, First Flight: the short tutorial
let learned = false; try { learned = localStorage.getItem('gw-learned') === '1'; } catch (e) { /* storage unavailable */ }
export const learn = () => { try { localStorage.setItem('gw-learned', '1'); } catch (e) { /* storage unavailable */ } };
// (a map that no longer exists, from an old link or a saved session, falls back to the first map)
// (Hong Kong is for computers: a whole city of real houses needs more memory than a phone gives a web page)
export const BIG_OK = !(typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
const KNOWN = ['school', 'kander', 'crater', 'normandy', 'wonders', 'lapland', ...(BIG_OK ? ['hongkong'] : [])];
let last = null; try { last = JSON.parse(localStorage.getItem('gw-progress') || 'null')?.last || null; } catch (e) { /* storage unavailable */ }
const asked = (q && q.get('chapter')) || globalThis.__gwChapter || carried || last || (learned ? 'kander' : 'school');
export const CHAPTER = KNOWN.includes(asked) ? asked : 'kander';
if (asked !== CHAPTER) { try { sessionStorage.removeItem('gw-chapter'); } catch (e) { /* storage unavailable */ } }
export const DATA_CHAPTER = CHAPTER === 'school' ? 'kander' : CHAPTER;      // First Flight is a corner of the first map: nothing more to download

// Hong Kong is as large as all the other maps together, more than one GitHub page may hold: online its files live on a page of their own, next to this one
const online = typeof location !== 'undefined' && location.hostname.endsWith('.github.io'), local = typeof location !== 'undefined' && location.hostname === 'localhost' && q && q.get('far');
const FAR = online ? `${location.origin}/gathering-winds-hongkong/` : local && /^[0-9]+$/.test(local) ? `http://localhost:${local}/` : '';
export const placed = (path) => (FAR && /^data\/(music\/)?hongkong\//.test(path) ? FAR + path : path);
