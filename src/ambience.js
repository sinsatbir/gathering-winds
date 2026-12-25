// Real recordings for the valley's ambience (all from Wikimedia Commons, free licences; see
// AMB_CREDITS). Loaded once in the background; until a clip arrives the game keeps its older
// synthesised sound for it, so nothing waits on the download.
//   bells: one strike of a Swiss tower bell (St. Georgen, St. Gallen) for the hours, and two
//   real peals (French church in Biel; Bern Minster) for the full ringing
//   weather: steady rain, six separate thunderclaps and rumbles (the wind stays synthesised)
//   water: a mountain stream for the rivers, a waterfall; cowbells from an alpine pasture
const DIR = 'data/sounds/amb/';
const NAMES = ['bell_strike', 'peal_small', 'peal_big', 'thunder1', 'thunder2', 'thunder3', 'thunder4', 'thunder5', 'thunder6',
  'thunder_close1', 'thunder_close2', 'thunder_close3', 'thunder_close4', 'thunder_close5',
  'rain', 'river', 'waterfall', 'cowbells'];
export const AMB = {};
let loading = null;
export function loadAmbience(ctx) {
  if (loading) return loading;
  // the loops first (heard all the time), then the bells and thunder
  const order = ['rain', 'river', 'waterfall', 'cowbells', ...NAMES.filter((n) => !['rain', 'river', 'waterfall', 'cowbells'].includes(n))];
  loading = (async () => {
    for (const n of order) {
      try {
        const buf = await fetch(new URL(DIR + n + '.mp3', document.baseURI)).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); });
        AMB[n] = await ctx.decodeAudioData(buf);
      } catch (e) { /* keep the synthesised fallback */ }
    }
    return AMB;
  })();
  return loading;
}
// a looping source of one clip, started at a random point so repeats don't line up
export function loopSource(ctx, buf) {
  const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
  s.start(0, Math.random() * buf.duration);
  return s;
}
// one-shot: plays a clip into `out` at time t, at a playback rate (pitch) and level
export function playClip(ctx, buf, out, { t = ctx.currentTime, rate = 1, vol = 1 } = {}) {
  const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = vol;
  s.connect(g).connect(out); s.start(t);
  return s;
}
export const AMB_CREDITS = [
  ['Church bells, Biel', 'Matutinho', 'CC BY-SA 4.0'], ['Bern Minster bells; St. Georgen hour strike, St. Gallen', 'Martin Thurnherr', 'CC BY-SA 4.0'],
  ['Thunderstorm', 'stephan', 'public domain'], ['Thunder claps', 'Jonathan Hunt', 'CC BY-SA 4.0'], ['Very close thunder cracks', 'Delorean76', 'CC BY-SA 3.0'], ['Thunder, large crack, rain', 'Ryan Sains', 'CC BY-SA 4.0'], ['Thunder, Bengaluru', 'Subhashish Panigrahi', 'CC BY-SA 4.0'], ['Heavy rain', 'Fiver, der Hellseher', 'CC BY-SA 3.0'],
['Mountain stream', 'jackthemurray', 'CC0'], ['Waterfall', 'Benzband', 'CC BY-SA 3.0'], ['Cowbells on Monte Baldo', 'Wittylama', 'CC BY-SA 4.0'],
];
