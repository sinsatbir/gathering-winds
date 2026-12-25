// Places worth seeing on the Kander map: real waterfalls (from swissNAMES3D and the swissTLM3D
// stream network, see tools/falls.py) and landmarks (swissNAMES3D positions, LV95).
// Game coordinates: x = E - 2619500, z = 1159500 - N.
import { CHAPTER } from './chapter.js';
const g = (E, N) => ({ x: E - 2619500, z: 1159500 - N });
// Crater Lake map: UTM zone 10N, x = E - 574000, z = 4752000 - N
const u = (E, N) => ({ x: E - 574000, z: 4752000 - N });
const CRATER = [
  { name: 'Crater Lake', type: 'lake', ...u(572690, 4754981), note: '594 m deep, filling the caldera of Mount Mazama' },
  { name: 'Wizard Island', type: 'peak', ...u(568959, 4754432), note: 'Cinder cone with its own summit crater' },
  { name: 'Phantom Ship', type: 'rock', ...u(576168, 4752609), note: 'Lava spire island, 400,000 years old' },
  { name: 'Rim Village', type: 'village', ...u(569773, 4751341), note: 'Crater Lake Lodge on the caldera rim' },
  { name: 'Mazama Village', type: 'village', ...u(568166, 4746328) },
  { name: 'Mount Scott', type: 'peak', ...u(580312, 4752778), note: '2721 m · stage goal' },
  { name: 'Llao Rock', type: 'peak', ...u(569902, 4756318), note: 'Lava flow cliff, 600 m above the lake' },
  { name: 'Garfield Peak', type: 'peak', ...u(571409, 4751036) },
  { name: 'Hillman Peak', type: 'peak', ...u(567550, 4755006), note: 'Highest point on the rim' },
  { name: 'Cleetwood Cove', type: 'lake', ...u(574769, 4758891), note: 'The only trail down to the water' },
  { name: 'The Pinnacles', type: 'rock', ...u(577184, 4747112), note: 'Fossil steam vents: pumice spires' },
];

// Normandy map: Lambert-93, x = E - 394000, z = 6924500 - N
const l = (E, N) => ({ x: E - 394000, z: 6924500 - N });
const NORMANDY = [
  { name: 'Utah Beach', type: 'beach', ...l(397600, 6930300), note: 'Exit 2, La Madeleine · landed 6 June 1944' },
  { name: 'Pouppeville', type: 'village', ...l(395988, 6929008), note: 'Exit 1, where the 4th Division met the 101st Airborne' },
  { name: 'Sainte-Marie-du-Mont', type: 'village', ...l(393150, 6928100) },
  { name: 'Douve estuary', type: 'lake', ...l(396982, 6923051), note: 'Where the Douve and Taute reach the Baie des Veys' },
  { name: 'Saint-Côme-du-Mont', type: 'village', ...l(389798, 6923491), note: 'Taken by the 101st Airborne, 8 June' },
  { name: 'N13 causeway', type: 'road', ...l(390722, 6921714), note: "Purple Heart Lane: the raised road over the flooded Douve" },
  { name: 'Carentan church', type: 'village', ...l(391498, 6920065), note: 'Notre-Dame de Carentan · stage goal' },
  { name: 'Hill 30', type: 'peak', ...l(389494, 6919218), note: 'Held by the 501st PIR, 10-13 June' },
  { name: 'Bloody Gulch', type: 'road', ...l(389089, 6918460), note: 'Counter-attack of 13 June' },
];

// Canyon of Wonders: a stitched world, plain game coordinates
const WONDERS = [
  { name: 'Grand Canyon', type: 'rock', x: 300, z: 3000, note: 'Arizona · the canyon entry, from USGS 3DEP and NAIP' },
  { name: 'Colorado River', type: 'lake', x: 1400, z: 900, note: 'Joined to the Verdon by one river' },
  { name: 'Azure Gorge', type: 'rock', x: -500, z: -2600, note: 'The Verdon, Provence · tree arches, glows at night' },
  { name: 'Finger mountains', type: 'peak', x: -2700, z: -3200, note: 'Sandstone columns after Zhangjiajie' },
  { name: 'Floating mountains', type: 'peak', x: -2350, z: -3400, note: 'Fly under them' },
  { name: 'Giant Forest', type: 'peak', x: 3000, z: -700, note: 'Sequoia, California · fly between the trunks' },
];
export const LANDMARKS = CHAPTER === 'crater' ? CRATER : CHAPTER === 'normandy' ? NORMANDY : CHAPTER === 'wonders' ? WONDERS : [
  { name: 'Oeschinensee', type: 'lake', ...g(2622112, 1149712), note: 'Glacial lake under the Blüemlisalp' },
  { name: 'Lake Thun', type: 'lake', ...g(2620600, 1170600), note: 'Stage goal' },
  { name: 'Blausee', type: 'lake', ...g(2617355, 1153486), note: 'Small, famously blue forest lake' },
  { name: 'Kandersteg', type: 'village', ...g(2618500, 1150300) },
  { name: 'Frutigen', type: 'village', ...g(2616400, 1159800) },
  { name: 'Spiez Castle', type: 'castle', ...g(2619123, 1170927), note: 'Medieval castle on Lake Thun' },
  { name: 'Tellenburg', type: 'castle', ...g(2616236, 1158258), note: 'Castle ruin above Frutigen' },
  { name: 'Felsenburg', type: 'castle', ...g(2618034, 1153469), note: 'Castle ruin on a rock spur' },
  { name: 'Niesen', type: 'peak', ...g(2616363, 1166131), note: '2362 m · pyramid-shaped viewpoint' },
  { name: 'Bire', type: 'peak', ...g(2619934, 1151093) },
  { name: 'Blüemlisalp Rothorn', type: 'peak', ...g(2624945, 1149341) },
];

export let FALLS = [];
export const fallsReady = (CHAPTER !== 'kander' && CHAPTER !== 'school' ? Promise.resolve({ ok: false }) : fetch('data/kander/falls.json')).then((r) => (r.ok ? r.json() : [])).then((list) => {
  FALLS = list.map((f) => {
    let top = f.pts[0];
    // the foot of the fall: the bottom of its steepest stretch (where the spray rises)
    let foot = f.pts.length - 1, best = -1;
    for (let i = 6; i < f.pts.length; i++) { const d = f.pts[i - 6][1] - f.pts[i][1]; if (d > best) { best = d; foot = i; } }
    // draw only the falling part: from where the stream starts to steepen down to just below the foot
    // (the gentle stream above and below would read as a stray line across the slope)
    let start = 0;
    while (start < foot - 6 && (f.pts[start][1] - f.pts[Math.min(foot, start + 4)][1]) / 12 < 0.45) start++;
    const s0 = Math.max(0, start - 1);
    f = { ...f, pts: f.pts.slice(s0, Math.min(f.pts.length, foot + 4)) };
    foot -= s0;
    const bot = f.pts[Math.max(0, Math.min(f.pts.length - 1, foot + 1))];
    top = f.pts[0];
    f.drop = Math.round(top[1] - bot[1]);
    const named = f.name !== 'Waterfall' && f.name !== 'Oeschinen cascade';
    return { ...f, x: (top[0] + bot[0]) / 2, z: (top[2] + bot[2]) / 2, top, bot, named, label: f.name === 'Oeschinen cascade' ? 'Oeschinen falls' : f.name };
  });
  return FALLS;
}).catch(() => []);
