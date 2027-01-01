// An even beat. A graphics chip that manages 25 to 45 pictures a second shows them at uneven moments, and the flight seems to jerk although nothing is slow.
// Where it cannot hold the full rate of the screen, every second (third …) refresh is used instead, and always the same one. The time it needs is
// measured on the chip itself where the browser allows it, so the picture can be made sharper when there is room and simpler before it drops a beat.
export class Steady {
  constructor(gl) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.gpu = 0; this.raf = 16.7; this.d = []; this.was = 0; this.last = 0; this.on = true; this.q = null; this.n = 0; this.slow = []; this.free = 0; }
  get step() { return Math.max(1, Math.round(33.3 / this.raf)) * this.raf; }
  // false: let this refresh of the screen pass
  tick(ts, idle) {
    const e = ts - this.was; this.was = ts; if (e > 3 && e < 60) { this.d.push(e); if (this.d.length > 90) this.d.shift(); if (++this.n % 45 === 0) { const s = [...this.d].sort((a, b) => a - b); this.raf = Math.max(4, s[Math.floor(s.length * 0.08)]); } }
    if (!this.on || idle || (this.ext && this.gpu && this.gpu < this.raf * 0.78 && this.free > 3)) { this.last = ts; return true; }
    if (ts - this.last < this.step - this.raf * 0.55) return false; this.last = ts; return true;
  }
  // time in the game runs evenly even where pictures come at uneven moments: each step is the average of the last ones, and what is owed is made up little by little
  even(dt) { this.avg = this.avg ? this.avg + (Math.min(dt, 0.1) - this.avg) * 0.08 : dt; this.owed = (this.owed || 0) + dt - this.avg; const back = Math.max(-this.avg * 0.12, Math.min(this.avg * 0.12, this.owed * 0.06)); this.owed = Math.max(-0.12, Math.min(0.12, this.owed - back)); return Math.min(0.06, this.avg + back); }
  begin() { if (!this.ext || this.q || (this.k = (this.k || 0) + 1) % 5) return; this.q = this.gl.createQuery(); this.gl.beginQuery(0x88BF, this.q); this.open = true; }
  end() { if (this.open) { this.gl.endQuery(0x88BF); this.open = false; this.wait = 0; return; } if (!this.q) return; const g = this.gl; if (g.getQueryParameter(this.q, g.QUERY_RESULT_AVAILABLE)) { if (!g.getParameter(0x8FBB)) { const m = g.getQueryParameter(this.q, g.QUERY_RESULT) / 1e6; if (m > 0.2 && m < 400) this.gpu = this.gpu ? this.gpu + (m - this.gpu) * 0.12 : m; } g.deleteQuery(this.q); this.q = null; } else if (++this.wait > 40) { g.deleteQuery(this.q); this.q = null; } }
  // a picture that came late: when, how late, how long the computer worked on it, and what else went on
  late(ms, js, what) { const t = performance.now(); this.slow.push([t, ms, js, what]); while (this.slow.length && (t - this.slow[0][0] > 60000 || this.slow.length > 200)) this.slow.shift(); }
  text() { const s = this.slow; if (!s.length) return 'no jerks in the last minute'; const w = s.reduce((a, b) => (b[1] > a[1] ? b : a)), busy = s.filter((q) => q[2] > 24).length, pic = s.filter((q) => q[3] && q[2] <= 24).length; return `jerks ${s.length} a minute${busy || pic ? ` (${busy} work, ${pic} pictures)` : ''}, worst ${w[1].toFixed(0)} ms (own ${w[2].toFixed(0)}${w[3] ? ', ' + w[3] : ''})`; }
}
