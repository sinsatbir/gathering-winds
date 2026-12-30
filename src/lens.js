// The camera's lens and shutter (Settings › Graphics › Cinematic): flight motion blur and a soft background, both in one drawing over the finished picture.
//   Motion blur   while the shutter is open the land slides past. How far, at each point, follows from its distance and from how the camera
//                 flew on since the last frame; turning counts for a third of that, or every bend would smear the whole view. Your flock flies
//                 along with the camera, so it stays sharp. The shutter is as long at 30 frames a second as at 120, and longer in a boost
//   Background    focused on your bird, the far land and the sky go a little soft, never the stage you are flying through
// Off costs nothing: the drawing is left out.
import * as THREE from 'three';

export class Lens {
  constructor(phone, half) {
    this.half = half; this.rt = null; this.t = 0; this.n = 0; this.open = 1 / 60; this.focus = 60; this.ok = false;
    this.pos = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.vel = new THREE.Vector3(); this._p = new THREE.Vector3(); this._v = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._m = new THREE.Matrix4(); this._one = new THREE.Vector3(1, 1, 1);
    this.mat = new THREE.ShaderMaterial({ defines: { TAPS: phone ? 8 : 12 }, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { tSrc: { value: null }, tDepth: { value: null }, uZ: { value: new THREE.Vector4() }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uMo: { value: 0 }, uSoft: { value: new THREE.Vector4() }, uH: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, tMove: { value: null }, uMk: { value: 0 }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tSrc, tDepth, tMove; uniform vec4 uZ, uSoft; uniform mat4 uInv, uPrev; uniform float uMo, uMk, uT; uniform vec2 uH, uPx; varying vec2 vUv;
        float zOf(float d){ return uZ.x / (uZ.y - d); }
        // how far out of focus (a share of the picture's height)
        float soft(float d){ return d > 0.99995 ? uSoft.w : uSoft.x * smoothstep(uSoft.y, uSoft.z, zOf(d)); }
        void main(){
          vec4 c = textureLod(tSrc, vUv, 0.0); float d = textureLod(tDepth, vUv, 0.0).r, z = zOf(d), co = soft(d); vec2 mv = vec2(0.0);
          if (uMo > 0.0) {
            vec4 h = uInv * vec4(vUv * 2.0 - 1.0, min(d, 0.99999) * 2.0 - 1.0, 1.0); vec3 w = h.xyz / h.w; vec4 mo = textureLod(tMove, vUv, 0.0); bool bird = mo.a > 0.8; w -= mo.xyz * uMk;      // (your flock stays sharp; a plane streaks by its own way through the view)
            if (!bird) { vec4 o = uPrev * vec4(w, 1.0); if (o.w > 0.5) { mv = vUv - (o.xy / o.w * 0.5 + 0.5); vec2 s = mv * vec2(uH.x, 1.0); mv *= min(1.0, 0.042 / max(length(s), 1e-5)); } }
          }
          float reach = max(co, length(mv * vec2(uH.x, 1.0)) * 0.5) * uH.y; if (reach < 0.7) { gl_FragColor = c; return; }
          // along the edge of something near (a wing, a roof) the picture stays as it is: that edge has been smoothed already, the distances have not
          float near = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; near += step(zOf(textureLod(tDepth, vUv + vec2(cos(a), sin(a)) * uPx * (i % 2 == 0 ? 1.0 : 2.1), 0.0).r), z * 0.8); } near = min(1.0, near / 2.5); if (near > 0.99) { gl_FragColor = c; return; }
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uT, vec2(0.06711056, 0.00583715)))), ws = 1.0; vec4 s = min(c, 6.0);
          for (int i = 0; i < TAPS; i++) {
            float f = (float(i) + j) / float(TAPS), a = float(i) * 2.39996 + j * 6.2832; vec2 p = vUv + co * sqrt(f) * vec2(cos(a) / uH.x, sin(a)) + mv * (fract(float(i) * 0.618034 + j) - 0.5); if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) continue;
            // what stands nearer (a bird, a tree in front) keeps its own sharp edge and does not run into the land behind it
            float zs = zOf(textureLod(tDepth, p, 0.0).r); if (zs < z * 0.8) continue; vec4 q = textureLod(tSrc, p, 0.0); if (!(q.r + q.g + q.b >= 0.0)) continue; s += min(q, 6.0); ws += 1.0; }
          gl_FragColor = mix(s / ws, c, near);      // (the fourth channel: how far above white, hdr.js)
        }` });
  }
  // once a frame, also while the blur is off: src the picture, depth its distances. Returns the texture to go on with
  run(r, src, w, h, depth, cam, on, flock, half, night, still, moves) {
    const now = performance.now(), dt = Math.min(0.2, (now - this.t) / 1000), U = this.mat.uniforms; this.t = now; this.n = (this.n + 1) % 64;
    cam.updateMatrixWorld(); const P = cam.position, step = this._v.copy(P).sub(this.pos), jump = !this.ok || dt >= 0.2 || step.length() > 40 || cam.quaternion.angleTo(this.q) > 0.35;
    if (jump) { this.vel.set(0, 0, 0); this._q.copy(cam.quaternion); } else { this.vel.lerp(step.divideScalar(Math.max(dt, 0.002)), 0.35); this._q.copy(this.q); }
    const quiet = !jump && P.equals(this.pos); this.pos.copy(P); this.q.copy(cam.quaternion); this.ok = true;
    const go = flock.anchor && flock.anchor.boosting; this.open += ((go ? 1 / 30 : 1 / 60) - this.open) * Math.min(1, dt * 3);
    const blur = on.blur && !quiet && !still, soft = on.soft; if (!blur && !soft) return src;
    const type = this.half ? THREE.HalfFloatType : THREE.UnsignedByteType; if (!this.rt || this.rt.width !== w || this.rt.height !== h) { if (this.rt) this.rt.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type }); this.rt.texture.generateMipmaps = false; }
    const N = cam.near, F = cam.far, B = this._m; U.tSrc.value = src; U.tDepth.value = depth; U.uZ.value.set(N * F / (F - N), F / (F - N), 0, 0); U.uH.value.set(cam.aspect, h); U.uPx.value.set(1 / depth.image.width, 1 / depth.image.height); U.uT.value = this.n * 5.588; U.uMo.value = blur ? 1 : 0;
    U.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    if (blur) {
      const k = this.open / Math.max(dt, 0.002), q = this._q.slerp(cam.quaternion, 1 - Math.min(1, 0.34 * k));
      B.compose(this._p.copy(P).addScaledVector(this.vel, -this.open), q, this._one).invert(); U.uPrev.value.multiplyMatrices(cam.projectionMatrix, B);
      U.tMove.value = moves || null; U.uMk.value = moves ? Math.min(2, k) : 0;
    }
    const lead = flock.birds[0], f = lead ? Math.min(400, lead.pos.distanceTo(P)) : 60; this.focus += (f - this.focus) * Math.min(1, dt * 2 + (jump ? 1 : 0)); const z0 = Math.max(420, this.focus * 3);
    if (soft) U.uSoft.value.set(0.0062, z0, z0 * 7, 0.0062 * 0.55 * (1 - 0.8 * night)); else U.uSoft.value.set(0, 1, 2, 0);
    return this.rt;
  }
}
