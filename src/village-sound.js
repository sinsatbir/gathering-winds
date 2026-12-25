// Village and valley sounds, placed where they really are (OpenStreetMap / swisstopo):
//   - church bells at the 23 churches and chapels: the hour struck on the tower bell, and in
//     the daytime now and then a full peal. Real Swiss recordings (one tower-bell strike, two
//     peals), pitched per church: big churches deeper, chapels higher. Synthesised partials
//     stand in until the recordings have loaded.
//   - cowbells on the mapped alpine meadows (not in winter): a few cows per herd, each with its
//     own bell, clonking in little bursts as they graze
//   - the rush of the Kander, Engstligen and Simme as you fly along them, louder over rapids
// Sounds are panned by direction relative to the view and muffled with distance.
import { AMB, loopSource, playClip } from './ambience.js';
const SPEED_OF_SOUND = 340;

export class VillageSound {
  constructor(poi, rivers) {
    this.bells = poi.filter((p) => p[0] === 'bell').map((p) => ({ x: p[1], z: p[2], big: p[3], name: p[4], note: p[3] ? 220 + (Math.abs(p[1] * 7 + p[2] * 3) % 90) : 400 + (Math.abs(p[1] + p[2]) % 140) }));
    this.meadows = poi.filter((p) => p[0] === 'meadow' || p[0] === 'hut').map((p, i) => ({ x: p[1], z: p[2], r: Math.max(80, p[3] || 120), cows: Array.from({ length: 3 + (i % 4) }, (_, k) => ({ f: 380 + ((i * 97 + k * 131) % 420), next: 0, ox: ((k * 37 + i * 11) % 100 - 50) / 50, oz: ((k * 53 + i * 29) % 100 - 50) / 50 })) }));
    this.rivers = rivers || [];
    this.nextBell = 8 + Math.random() * 10; this.riverT = 0; this.riverLoud = 0;
    this.ctx = null;
  }

  _init(ctx, master) {
    this.ctx = ctx; this.master = master;
    // a small room-less "valley" reverb: two damped feedback delays
    const wet = ctx.createGain(); wet.gain.value = 0.32;
    const mk = (t, fb) => { const d = ctx.createDelay(2); d.delayTime.value = t; const g = ctx.createGain(); g.gain.value = fb; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; d.connect(lp).connect(g).connect(d); return [d, lp]; };
    const [d1, o1] = mk(0.37, 0.42), [d2, o2] = mk(0.71, 0.33);
    this.send = ctx.createGain(); this.send.connect(d1); this.send.connect(d2);
    o1.connect(wet); o2.connect(wet); wet.connect(master);
    // river rush: brown-ish noise through two band-passes (the low roar and the hiss of spray)
    const len = ctx.sampleRate * 3, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let b = 0; for (let i = 0; i < len; i++) { b = 0.97 * b + 0.25 * (Math.random() * 2 - 1); d[i] = b * 0.6 + (Math.random() * 2 - 1) * 0.12; } }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lo = ctx.createBiquadFilter(); lo.type = 'bandpass'; lo.frequency.value = 450; lo.Q.value = 0.5;
    const hi = ctx.createBiquadFilter(); hi.type = 'bandpass'; hi.frequency.value = 2600; hi.Q.value = 0.7;
    this.rLo = ctx.createGain(); this.rHi = ctx.createGain(); this.rLo.gain.value = 0; this.rHi.gain.value = 0;
    this.rPan = ctx.createStereoPanner();
    src.connect(lo).connect(this.rLo).connect(this.rPan); src.connect(hi).connect(this.rHi).connect(this.rPan);
    this.rPan.connect(master); src.start();
  }

  // a sound source at (x, y, z): gain, low-pass and pan for the listener
  _place(x, y, z, cam, fwd, ref) {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z, d = Math.hypot(dx, dy, dz);
    const gain = 1 / (1 + (d / ref) ** 1.6);
    const rx = fwd.z, rz = -fwd.x;                          // listener's right (y-up, looking along fwd)
    const pan = Math.max(-0.9, Math.min(0.9, -(dx * rx + dz * rz) / (d + 1)));
    const cut = Math.max(500, 16000 / (1 + d / 400));
    return { d, gain, pan, cut, delay: d / SPEED_OF_SOUND };
  }
  _voice(pl, t, vol) {
    const ctx = this.ctx;
    const g = ctx.createGain(), lp = ctx.createBiquadFilter(), p = ctx.createStereoPanner();
    lp.type = 'lowpass'; lp.frequency.value = pl.cut; p.pan.value = pl.pan; g.gain.value = vol * pl.gain;
    g.connect(lp).connect(p); p.connect(this.master); p.connect(this.send);
    return g;
  }

  // one bell stroke: inharmonic partials, the low ones ringing longest
  _bell(t, f, out, vol = 1) {
    const ctx = this.ctx;
    const parts = [[0.5, 0.5, 9], [1, 0.8, 6], [1.2, 0.55, 4.5], [1.5, 0.3, 3.5], [2, 0.65, 3], [2.5, 0.22, 2], [2.67, 0.2, 1.8], [3.01, 0.18, 1.4], [4.07, 0.1, 0.9], [5.15, 0.06, 0.6]];
    for (const [r, a, dec] of parts) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f * r * (1 + (Math.random() - 0.5) * 0.002);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * 0.09 * vol, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g).connect(out); o.start(t); o.stop(t + dec + 0.05);
    }
    // the clapper's strike
    const n = ctx.createBufferSource(), len = Math.floor(ctx.sampleRate * 0.03), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    n.buffer = b; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = f * 3;
    const ng = ctx.createGain(); ng.gain.value = 0.12 * vol; n.connect(hp).connect(ng).connect(out); n.start(t);
  }

  // one cowbell clonk: a hollow metallic note that dies fast
  _cowbell(t, f, out, vol) {
    const ctx = this.ctx;
    for (const [r, a, dec] of [[1, 1, 0.55], [1.51, 0.6, 0.4], [2.03, 0.45, 0.3], [2.78, 0.3, 0.22], [3.7, 0.15, 0.15]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = r === 1 ? 'triangle' : 'sine';
      o.frequency.value = f * r;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * 0.07 * vol, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g).connect(out); o.start(t); o.stop(t + dec + 0.05);
    }
  }

  update(dt, { ctx, master, muted, cam, fwd, ground, night, winter, hour, rain }) {
    if (!ctx || muted) return;
    if (!this.ctx) this._init(ctx, master);
    const now = ctx.currentTime, agl = cam.y - ground;

    // ---- church bells
    // only heard when you are near a church: checked every few seconds, and a church that has
    // just rung waits a while before it rings again
    this.nextBell -= dt;
    if (this.nextBell <= 0) {
      this.nextBell = 5;
      // within ~400 m of the tower and below ~300 m above the ground; higher up, the wind drowns it
      let best = null, bd = 400;
      if (agl < 300) for (const b of this.bells) { const d = Math.hypot(b.x - cam.x, b.z - cam.z); if (d < bd && now > (b.quietUntil || 0)) { bd = d; best = b; } }
      if (best && Math.random() < 0.5) {
        best.quietUntil = now + 120 + Math.random() * 90;
        this.nextBell = 25;
        const y = ground + 30;
        const pl = this._place(best.x, y, best.z, cam, fwd, 110);
        const out = this._voice(pl, now, 1.6);
        this.ringing = { b: best, y, out, until: now + 45 };   // follows you: fades as you fly away
        const t0 = now + pl.delay;
        const rate = best.big ? 0.82 + (best.note - 220) / 90 * 0.2 : 1.02 + (best.note - 400) / 140 * 0.16;
        if (AMB.bell_strike && (AMB.peal_small || AMB.peal_big)) {
          if (!night && Math.random() < 0.45) {
            const pb = best.big ? AMB.peal_big || AMB.peal_small : AMB.peal_small || AMB.peal_big;
            playClip(ctx, pb, out, { t: t0, rate, vol: best.big ? 1.1 : 0.8 });
          } else {
            // the hour, struck on the tower bell, each stroke left to ring into the next
            const n = ((Math.floor(hour) + 11) % 12) + 1;
            for (let i = 0; i < n; i++) playClip(ctx, AMB.bell_strike, out, { t: t0 + i * (2.1 + Math.random() * 0.2), rate, vol: best.big ? 1 : 0.7 });
          }
        } else if (!night && Math.random() < 0.45) {
          // a peal: three or four bells (tower bell + smaller ones) in changing rounds, ~30 s
          const notes = best.big ? [best.note, best.note * 1.189, best.note * 1.335, best.note * 1.498] : [best.note, best.note * 1.26];
          let t = t0;
          for (let k = 0; k < (best.big ? 34 : 18); k++) { this._bell(t, notes[k % notes.length] * (k % 7 === 6 ? 1.0 : 1), out, 0.75); t += 0.62 + Math.random() * 0.25; if (k % notes.length === notes.length - 1 && Math.random() < 0.4) notes.push(notes.shift()); }
        } else {
          // strike the hour: four quarter tones, then the hour on the tower bell
          const n = ((Math.floor(hour) + 11) % 12) + 1;
          const q = [best.note * 1.498, best.note * 1.335, best.note * 1.189, best.note * 1.498];
          q.forEach((f, i) => this._bell(t0 + i * 1.1, f, out, 0.55));
          for (let i = 0; i < n; i++) this._bell(t0 + 5.5 + i * 2.3, best.note, out, 1);
        }
      }
    }

    // a bell that is still ringing fades (and pans) with where you are now, gone beyond ~600 m
    if (this.ringing) {
      const R = this.ringing;
      if (now > R.until) this.ringing = null;
      else {
        const pl = this._place(R.b.x, R.y, R.b.z, cam, fwd, 110);
        const hz = Math.hypot(R.b.x - cam.x, R.b.z - cam.z), far = Math.max(0, 1 - Math.max(0, hz - 350) / 250) * Math.max(0, 1 - Math.max(0, agl - 300) / 150);
        R.out.gain.setTargetAtTime(1.6 * pl.gain * far, now, 0.3);
      }
    }

    // ---- cowbells (meadows near you, low enough to hear them, not in winter): the recorded
    // herd, as loud as the nearest pasture is close; synthesised clonks until it has loaded
    if (AMB.cowbells && !this.cowRec) {
      this.cowRec = ctx.createGain(); this.cowRec.gain.value = 0; this.cowPan = ctx.createStereoPanner();
      this.cowLp = ctx.createBiquadFilter(); this.cowLp.type = 'lowpass'; this.cowLp.frequency.value = 6000;
      loopSource(ctx, AMB.cowbells).connect(this.cowLp).connect(this.cowRec).connect(this.cowPan);
      this.cowPan.connect(master); this.cowPan.connect(this.send);
    }
    if (this.cowRec) {
      let near = null, nd = 1e9;
      if (!winter && agl < 450) for (const m of this.meadows) { const d = Math.max(0, Math.hypot(m.x - cam.x, m.z - cam.z) - m.r * 0.5); if (d < nd && d < 450) { nd = d; near = m; } }
      let v = 0;
      if (near) {
        const pl = this._place(near.x, ground, near.z, cam, fwd, 80);
        v = Math.min(0.9, pl.gain * 1.6) * (1 - Math.min(1, nd / 450)) * (night ? 0.4 : 1) * (rain ? 0.6 : 1);
        this.cowPan.pan.setTargetAtTime(pl.pan * 0.7, now, 0.4); this.cowLp.frequency.setTargetAtTime(pl.cut, now, 0.4);
      }
      this.cowRec.gain.setTargetAtTime(v, now, 0.8);
    } else if (!winter && agl < 650) {
      for (const m of this.meadows) {
        const d = Math.hypot(m.x - cam.x, m.z - cam.z);
        if (d > m.r + 700) continue;
        for (const c of m.cows) {
          if (now < c.next) continue;
          // grazing: a short burst of clonks, then a pause (longer at night, when cows rest)
          const burst = 1 + Math.floor(Math.random() * 4);
          c.next = now + (night ? 9 : 2.5) + Math.random() * (night ? 20 : 7);
          const x = m.x + c.ox * m.r * 0.6, z = m.z + c.oz * m.r * 0.6;
          const pl = this._place(x, ground, z, cam, fwd, 70);
          if (pl.gain < 0.004) continue;
          const out = this._voice(pl, now, rain ? 0.6 : 1);
          let t = now + pl.delay + Math.random() * 0.3;
          for (let k = 0; k < burst; k++) { this._cowbell(t, c.f * (1 + (Math.random() - 0.5) * 0.01), out, 0.7 + Math.random() * 0.5); t += 0.28 + Math.random() * 0.35; }
        }
      }
    }

    // ---- river rush (nearest river segment, checked a few times a second)
    this.riverT -= dt;
    if (this.riverT <= 0) {
      this.riverT = 0.2;
      let best = 1e9, bx = 0, bz = 0, steep = 0, w = 10;
      for (const r of this.rivers) {
        const p = r.p;
        for (let i = 0; i < p.length - 1; i += 1) {
          const ax = p[i][0], az = p[i][1], ex = p[i + 1][0] - ax, ez = p[i + 1][1] - az;
          if (Math.abs(ax - cam.x) > 1500 || Math.abs(az - cam.z) > 1500) continue;
          const l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((cam.x - ax) * ex + (cam.z - az) * ez) / l2));
          const qx = ax + ex * t, qz = az + ez * t, d = Math.hypot(qx - cam.x, qz - cam.z);
          if (d < best) { best = d; bx = qx; bz = qz; w = r.w; steep = Math.max(0, p[i][2] - p[i + 1][2]) / Math.sqrt(l2); }
        }
      }
      const d3 = Math.hypot(best, agl);
      this.riverLoud = (w / 16) * (0.6 + Math.min(1, steep * 25) * 0.8) / (1 + (d3 / 90) ** 1.5) * Math.max(0, 1 - d3 / 600);   // silent once you're well away from it
      const pl = this._place(bx, ground, bz, cam, fwd, 90);
      this.rPan.pan.setTargetAtTime(pl.pan * 0.6, now, 0.3);
    }
    const v = Math.min(0.5, this.riverLoud) * (winter ? 0.5 : 1);
    // the recorded mountain stream replaces the filtered noise once it has loaded
    if (AMB.river && !this.rRec) {
      this.rRec = ctx.createGain(); this.rRec.gain.value = 0;
      loopSource(ctx, AMB.river).connect(this.rRec).connect(this.rPan);
    }
    if (this.rRec) {
      this.rRec.gain.setTargetAtTime(v * 2.4, now, 0.4);
      this.rLo.gain.setTargetAtTime(0, now, 0.4); this.rHi.gain.setTargetAtTime(0, now, 0.4);
    } else {
      this.rLo.gain.setTargetAtTime(v * 0.55, now, 0.4);
      this.rHi.gain.setTargetAtTime(v * 0.3, now, 0.4);
    }
  }
}
