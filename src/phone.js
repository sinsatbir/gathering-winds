// Phones are not all alike: a Mali-G77 or a recent Adreno has more graphics power than many laptops, an entry-level phone a tenth of it.
const STRONG = /Mali-G(7[6-9]|[67]1[05]|720|725|9\d\d)\b|Immortalis|Adreno \(TM\) (6[4-9]\d|7[3-9]\d|8\d\d)|Xclipse|Apple GPU/i;
export const strongPhone = (gpu, mobile, memory = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 8) => !!mobile && STRONG.test(gpu) && memory >= 4;

// An even beat. A 120 or 144 Hz screen asks for a picture every 7 or 8 ms; a phone that needs 10 then shows some for one beat and some for two, which
// looks like stutter, and it runs hot. So every second beat is used there: 60 or 72 pictures a second, evenly spaced, at half the heat.
export function pacer() {
  let last = 0, n = 0, every = 1; const gaps = [];
  return (ts) => {
    const g = ts - last; last = ts; if (g > 2 && g < 60) { gaps.push(g); if (gaps.length >= 90) { gaps.sort((a, b) => a - b); every = gaps[9] < 9.6 ? 2 : 1; gaps.length = 0; } }
    return ++n % every === 0;
  };
}
