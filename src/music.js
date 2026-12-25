// Quiet generative music on @audiorective/core + @audiorective/clock.
// A slow pad (four detuned voices on a chord that changes every two bars) under sparse,
// soft plucked notes from a pentatonic scale, through a long dark echo. It stays in the
// background: no drums, low level, wide gaps. `swell(seconds)` lifts it for a canyon draft;
// `finale()` resolves to the home chord and brightens for the finish.
import { AudioProcessor } from '@audiorective/core';
import { Clock, Timeline, LinearBarRuler } from '@audiorective/clock';

const BPM = 66;
const ROOT = 146.83; // D3
const hz = (st) => ROOT * Math.pow(2, st / 12);
// I – vi – IV – V-ish in D major, voiced low and open (semitones from D3)
const CHORDS = [[0, 7, 12, 16], [-3, 4, 9, 12], [-5, 2, 7, 11], [-7, 2, 5, 9], [0, 7, 14, 16], [-3, 7, 12, 16]];
const SCALE = [12, 14, 16, 19, 21, 24, 26, 28]; // D major pentatonic, an octave up

export class Music extends AudioProcessor {
  constructor(ctx) {
    const out = new GainNode(ctx, { gain: 0 });
    const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1400, Q: 0.4 });
    const padBus = new GainNode(ctx, { gain: 0.5 }), pluckBus = new GainNode(ctx, { gain: 0.32 });
    const echo = new DelayNode(ctx, { delayTime: 60 / BPM * 0.75, maxDelayTime: 2 });
    const fb = new GainNode(ctx, { gain: 0.42 }), echoLp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1800 });
    const wet = new GainNode(ctx, { gain: 0.35 });
    super(ctx, ({ param }) => ({
      params: {
        volume: param({ default: 0, bind: out.gain }),
        brightness: param({ default: 1400, bind: tone.frequency }),
        density: param({ default: 0.22 }),            // chance of a pluck on each eighth note
      },
    }));
    padBus.connect(tone); pluckBus.connect(tone);
    tone.connect(out);
    pluckBus.connect(echo); echo.connect(echoLp).connect(fb).connect(echo); echoLp.connect(wet).connect(out);
    this._n = { out, padBus, pluckBus };
    this._chord = 0; this._last = -1; this._final = false;
    const timeline = new Timeline({ audioContext: ctx, bpm: BPM }).addRuler('bar', new LinearBarRuler({ numerator: 4, denominator: 4 }));
    this._clock = new Clock({
      timeline,
      onTick: (w) => {
        for (const { time, index } of w.rulers.bar.grid(1)) if (index % 2 === 0) this._pad(time, index);
        for (const { time, index } of w.rulers.bar.grid(8)) this._maybePluck(time, index);
      },
    });
  }

  get output() { return this._n.out; }

  start(level) {
    if (!this._running) { this._clock.start(); this._running = true; }
    this.setLevel(level);
  }
  stop() { if (this._running) { this._clock.pause(); this._running = false; } }

  // follow the Music slider (0..1) smoothly
  setLevel(v, seconds = 2) {
    const p = this.params.volume, t = this.context.currentTime;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.read ? p.read() : p.value, t);
    p.linearRampToValueAtTime(0.16 * v, t + seconds);
    this._level = v;
  }

  // a canyon draft: open the filter and play more notes for a while, then settle again
  swell(seconds = 14) {
    const b = this.params.brightness, t = this.context.currentTime;
    b.cancelScheduledValues(t);
    b.setValueAtTime(b.read ? b.read() : b.value, t);
    b.linearRampToValueAtTime(4200, t + 3);
    b.linearRampToValueAtTime(1400, t + seconds);
    this.params.density.value = 0.5;
    clearTimeout(this._sw); this._sw = setTimeout(() => { this.params.density.value = 0.22; }, seconds * 1000);
  }

  // the finish: home chord, brighter, a rising run
  finale() {
    this._final = true; this._chord = 0;
    const b = this.params.brightness, t = this.context.currentTime;
    b.cancelScheduledValues(t); b.setValueAtTime(b.read ? b.read() : b.value, t); b.linearRampToValueAtTime(5000, t + 4);
    SCALE.forEach((st, i) => this._pluck(t + 0.3 + i * 0.28, hz(st), 0.9));
  }

  _pad(time, index) {
    if (!this._final && index !== this._last) {
      this._last = index;
      this._chord = (this._chord + 1 + (Math.random() < 0.3 ? 1 : 0)) % CHORDS.length;
    }
    const len = 60 / BPM * 8 + 1.5, ctx = this.context;
    for (const st of CHORDS[this._final ? 0 : this._chord]) {
      for (const det of [-6, 6]) {
        const o = new OscillatorNode(ctx, { type: 'triangle', frequency: hz(st), detune: det });
        const g = new GainNode(ctx, { gain: 0 });
        g.gain.setValueAtTime(0, time);
        g.gain.linearRampToValueAtTime(0.05, time + 2.5);
        g.gain.setValueAtTime(0.05, time + len - 3);
        g.gain.linearRampToValueAtTime(0, time + len);
        o.connect(g).connect(this._n.padBus);
        o.start(time); o.stop(time + len + 0.1);
      }
    }
  }

  _maybePluck(time, index) {
    if (Math.random() > this.params.density.value) return;
    const chord = CHORDS[this._chord];
    // prefer notes that sit in the current chord
    let st = SCALE[Math.floor(Math.random() * SCALE.length)];
    if (Math.random() < 0.6) st = chord[1 + Math.floor(Math.random() * 3)] + 12;
    this._pluck(time, hz(st), 0.45 + Math.random() * 0.4);
  }

  _pluck(time, f, v) {
    const ctx = this.context;
    const o = new OscillatorNode(ctx, { type: 'sine', frequency: f });
    const o2 = new OscillatorNode(ctx, { type: 'sine', frequency: f * 2.005 });
    const g = new GainNode(ctx, { gain: 0 }), g2 = new GainNode(ctx, { gain: 0.18 });
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(0.22 * v, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0005, time + 2.8);
    o.connect(g); o2.connect(g2).connect(g); g.connect(this._n.pluckBus);
    o.start(time); o2.start(time); o.stop(time + 3); o2.stop(time + 3);
  }

  destroy() { this._clock.stop(); super.destroy(); }
}
