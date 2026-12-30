// HDR on the screen (Settings › Graphics › HDR): the sun, its glints on water, lamps, fire and lit cloud edges shine brighter than the white of a page.
// The game has always worked in real light and fitted it to an ordinary screen at the very end. WebGL can only hand over that fitted picture, so:
//   1  the last passes also note, in the picture's unused fourth channel, how far each point was above white (HDR_GAIN below; 1 = not at all).
//      Marks, snow and rain drawn over it afterwards close that channel again by themselves, so they keep their ordinary brightness
//   2  this file copies the finished picture into a WebGPU canvas lying over the game's own, which may go past white, and lifts those points
// Everything up to white looks exactly as without it. Off costs nothing: the shaders are built without the note, and there is no second canvas.

export const HDR_LEVELS = [['soft', 'Soft', 1.0], ['normal', 'Normal', 1.6], ['strong', 'Strong', 2.3]];      // how many times brightness doubles at most

// l: the light of a point times its exposure. By day it begins at 0.75 (sunlit snow and cloud) and is full at 8 (the sun is about 10); at night from 0.42 to 2.5, for lamps, fire and northern lights
export const HDR_K = { value: 1 }, HDR_T = { value: null };      // [where it begins, where it is full], set with every picture (hdrRange)
export const hdrRange = (v, night) => v.set(0.75 - 0.33 * night, 8 - 5.5 * night);
export const HDR_GAIN = /* glsl */`
  #ifdef HDR
  uniform float uHdrK; uniform vec2 uHdrT;
  float gwNote(vec3 c) { float l = max(c.r, max(c.g, c.b)) * uHdrK; return l > uHdrT.x ? 1.0 - pow(clamp(log2(l / uHdrT.x) / log2(uHdrT.y / uHdrT.x), 0.0, 1.0), 1.15) : 1.0; }
  #endif`;

const WGSL = `
  @group(0) @binding(0) var pic: texture_2d<f32>;
  @group(0) @binding(1) var<uniform> k: vec4f;
  @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
  @fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
    let c = textureLoad(pic, vec2i(p.xy), 0);
    if (c.a > 0.998) { return vec4f(c.rgb, 1.0); }
    let l = select(pow((c.rgb + 0.055) / 1.055, vec3f(2.4)), c.rgb / 12.92, c.rgb <= vec3f(0.04045)) * exp2((1.0 - c.a) * k.x);
    return vec4f(select(1.055 * pow(l, vec3f(1.0 / 2.4)) - 0.055, l * 12.92, l <= vec3f(0.0031308)), 1.0);
  }`;

const screenHDR = typeof matchMedia === 'function' ? matchMedia('(dynamic-range: high)') : null;
const ANDROID = /Android/i.test(navigator.userAgent), APPLE = /Apple/i.test(navigator.vendor || '');

export class Hdr {
  // src: the game's canvas; onchange(on): build the shaders with or without the note, and draw again
  constructor(src, onchange) { this.src = src; this.onchange = onchange; this.on = false; this.want = false; this.busy = false; this.err = ''; this.stops = 1.6; this.told = () => {}; screenHDR?.addEventListener?.('change', () => { this.told(); this.set(this.want); }); }
  get screen() { return !!(screenHDR && screenHDR.matches); }
  // why it cannot be had here, or null. (Android browsers do not always say that the screen can do it, so there you may try)
  na() {
    if (!navigator.gpu || APPLE) return 'This browser cannot show games in HDR yet. Chrome and Edge can.';
    if (!this.screen && !ANDROID) return 'This screen is not in HDR. If yours can do it, switch HDR on in the display settings of your computer first.';
    return null;
  }
  async set(want) {
    this.want = want; if (this.busy) return; this.busy = true;
    try {
      while (this.on !== (this.want && !this.na() && !this.err)) { if (this.on) this._stop(); else await this._start(); }
    } catch (e) { this.err = 'HDR did not start on this device. Everything else works as before.'; this._stop(); console.warn('HDR:', e && e.message); }
    this.busy = false; this.told();
  }
  async _start() {
    const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!a) throw new Error('no adapter');
    const d = this.dev = await a.requestDevice(); d.lost.then(() => { if (this.dev !== d) return; this.err = 'HDR stopped because the graphics chip was restarted. Reload the page to use it again.'; this.set(this.want); });
    const c = this.canvas = document.createElement('canvas'); c.id = 'hdr'; c.setAttribute('aria-hidden', 'true'); c.width = this.src.width; c.height = this.src.height;
    const x = this.ctx = c.getContext('webgpu'); x.configure({ device: d, format: 'rgba16float', colorSpace: 'srgb', alphaMode: 'opaque', toneMapping: { mode: 'extended' }, ...(this.test || {}) });
    if (x.getConfiguration && x.getConfiguration()?.toneMapping?.mode !== 'extended') throw new Error('no extended range');
    const m = d.createShaderModule({ code: WGSL });
    this.pipe = await d.createRenderPipelineAsync({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba16float' }] }, primitive: { topology: 'triangle-list' } });
    this.buf = d.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); this.tex = null; this.on = true; this.onchange(true);
  }
  _stop() {
    const was = this.on, d = this.dev; this.on = false; this.dev = null; this.canvas?.remove(); if (this.tex) this.tex.destroy(); this.tex = this.ctx = this.canvas = this.pipe = null; d?.destroy(); if (was) this.onchange(false);
  }
  // after the last thing has been drawn into the game's canvas, in the same turn (its picture is gone after that)
  show() {
    if (!this.on) return; const d = this.dev, s = this.src, w = s.width, h = s.height;
    if (!this.tex || this.tex.width !== w || this.tex.height !== h) {
      if (this.tex) this.tex.destroy(); this.canvas.width = w; this.canvas.height = h;
      this.tex = d.createTexture({ size: [w, h], format: 'rgba8unorm', usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
      this.bind = d.createBindGroup({ layout: this.pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: this.tex.createView() }, { binding: 1, resource: { buffer: this.buf } }] });
    }
    d.queue.writeBuffer(this.buf, 0, new Float32Array([this.stops, 0, 0, 0]));
    d.queue.copyExternalImageToTexture({ source: s }, { texture: this.tex, colorSpace: 'srgb', premultipliedAlpha: true }, [w, h]);      // (as it is: the fourth channel is a note, not see-through)
    const e = d.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: this.ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }] });
    p.setPipeline(this.pipe); p.setBindGroup(0, this.bind); p.draw(3); p.end(); d.queue.submit([e.finish()]);
    if (!this.canvas.isConnected) s.after(this.canvas);      // only once it holds a picture
  }
}
