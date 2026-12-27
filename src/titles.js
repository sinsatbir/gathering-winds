// What the end titles say. Everybody and everything named here really had a part in the game; the full sources, with links
// and licences, are in Settings > Credits.
import { SPECIES, GROUPS } from './birds.js';
import { loadSoundManifest } from './calls.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const role = (what, who) => `<div class="role"><span>${what}</span><b>${who}</b></div>`, head = (t) => `<h3>${t}</h3>`, small = (t) => `<p class="sm">${t}</p>`;
let voices = []; loadSoundManifest().then((m) => { const S = new Set(); for (const c of Object.values(m)) for (const s of c.sources || []) { const w = String(s.who || '').replace(/^\(c\)\s*/i, '').replace(/,\s*(some|no) rights reserved.*$/i, '').trim(); if (w && !/^(some|no) rights reserved/i.test(w) && ![...S].some((q) => q.toLowerCase() === w.toLowerCase())) S.add(w); } voices = [...S].sort((a, b) => a.localeCompare(b)); }).catch(() => {});

const JOURNEY = [
  ['kander', 'Oeschinensee to Lake Thun', 'First Light · Falling Water · Green Valley · Wide Water', 'Terrain, photographs and houses © swisstopo · Map details © OpenStreetMap contributors'],
  ['crater', 'Crater Lake to Mount Scott', 'Still Blue · Rim Wind · Old Fire · Summit', 'Terrain USGS 3DEP · Photographs USDA NAIP'],
  ['normandy', 'Utah Beach to Carentan', 'Dark Water · Before Dawn · The Road Inland', 'Terrain and 1950s photographs IGN Géoplateforme'],
  ['wonders', 'Canyon of Wonders', 'Red Stone · River Below · Two Moons · Gate of Light', 'Grand Canyon, Bryce Canyon and Sequoia, USGS and USDA · Verdon Gorge, IGN'],
  ['lapland', 'Lapland, Christmas Eve', 'Alone · Wings · Northern Lights · Home', 'Ounas-Pallastunturi fells, National Land Survey of Finland'],
];
const LOGO = '<svg viewBox="40 20 110 44" aria-hidden="true"><path d="M93 28 q4 -3 7 1 q3 -4 7 -1M77 36 q4 -3 7 1 q3 -4 7 -1M109 36 q4 -3 7 1 q3 -4 7 -1M61 44 q4 -3 7 1 q3 -4 7 -1M125 44 q4 -3 7 1 q3 -4 7 -1M45 52 q4 -3 7 1 q3 -4 7 -1"/></svg>';

export function titlesHTML(r) {
  const birds = GROUPS.flatMap((g) => Object.keys(SPECIES).filter((k) => SPECIES[k].group === g && !SPECIES[k].spirit)).map((k) => SPECIES[k].label);
  return `${LOGO}<h1>Gathering Winds</h1>
  <div class="role lead"><span>Created and directed by</span><b>Satbir Singh</b><i>Idea · Game design · Art direction · Music direction<br>Choice of places and birds · Flight testing, every build</i></div>
  ${role('Programming, pictures and sound design', 'Claude (Anthropic)')}
  ${head('The journey')}
  ${JOURNEY.map(([id, name, music, src]) => `<figure><img src="ui/still-${id}.webp" alt="" loading="eager" onerror="this.remove()"><figcaption><b>${name}</b><i>${music}</i><small>${src}</small></figcaption></figure>`).join('')}
  ${head('The music')}
  ${role('Pieces made with', 'Google Flow Music')}${role('Cut and joined to follow the flight', 'Claude (Anthropic)')}${role('End titles', 'Homeward')}
  ${small('Carols at the homes: Jingle Bells, Deck the Halls, We Wish You a Merry Christmas, Joy to the World, God Rest Ye Merry Gentlemen, Good King Wenceslas, The First Noel, and Stille Nacht by Franz Xaver Gruber. All in the public domain. Played on the FluidR3 instruments by Frank Wen.')}
  ${head('The birds')}
  <div class="cast">${birds.map((b) => `<span>${esc(b)}</span>`).join('')}</div>
  ${small('Five birds built feather by feather by Claude; the others modelled with Meshy AI and set to flight by hand. Photographs from Wikimedia Commons and iNaturalist, by the people named in Settings > Credits.')}
  ${voices.length ? `${head('Bird voices recorded by')}<div class="cast names">${voices.map((v) => `<span>${esc(v)}</span>`).join('')}</div>${small('From xeno-canto.org and iNaturalist, under Creative Commons licences')}` : ''}
  ${head('Bells, thunder, water and wind')}
  ${small('Matutinho · Martin Thurnherr · stephan · Jonathan Hunt · Ryan Sains · Subhashish Panigrahi · Delorean76 · Fiver, der Hellseher · jackthemurray · Benzband · Wittylama')}
  ${head('Built with')}
  ${small('three.js · Vite · plants, bark, rock and snow from Poly Haven')}
  ${head('Inspired by')}
  ${small('Gathering Sky, by A Stranger Gravity (2015)')}
  ${head('In remembrance')}
  ${small('Of everyone who was in Normandy in June 1944')}
  ${head('Your flight home')}
  <p class="you">${esc(r.birds)} birds · ${esc(r.time)} in the air</p>
  ${small('No birds were harmed in the making of this game.')}
  <div class="fin">${LOGO}<p>Thank you for flying</p><h2>Merry Christmas</h2></div>`;
}
