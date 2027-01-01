// Real 3D bird models (animated, hand-modelled) for the species that have one. Each model's
// wingbeat is a set of morph targets (one per frame of the flap); every bird in the flock plays
// it at its own flap phase and strength, and holds a level glide pose when it soars.
// Models: Flamingo, Stork and Parrot by mirada for "3 Dreams of Black" (ro.me), distributed
// with the three.js examples. The golden eagle was generated with Meshy AI (CC BY 4.0) from a
// Wikimedia Commons photo by Pierre-Marie Epiney (CC BY-SA 2.0, "Aigle royal DSC7212"); it has no animation of its own,
// so its wings are bent by the same articulated wing (shoulder, elbow, wrist) as the procedural birds.
// The white stork was generated with Meshy AI from a Commons photo by Jakub Hałun (CC BY 4.0).
// The Amur falcon was generated with Meshy AI from a Commons photo by ChanduBandi (CC BY 2.0).
// The scarlet macaw and bee-eater (v2) were generated with Meshy AI from Meshy-generated reference images.
// The resplendent quetzal was generated with Meshy AI (CC BY 4.0) from a Meshy-generated reference
// image (no flight photos of quetzals are freely licensed), coloured after a photo on Commons.
// Stored as glTF JSON (the artifact host doesn't serve .glb).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wingSegments, wingSpineGLSL } from './birds.js';
import { CITY as CLOSE } from './world.js';
const NEARB = CLOSE ? '1.6' : '7.2';      // nearer than this a wing before the eye dissolves; where one flies close behind small birds they stay whole

// species key -> model file, plus recolouring where the model's paint is off
export const BIRD_MODELS = {
  stork: { file: 'stork_meshy.gltf.json', rig: true, shoulder: 0.07 },   // narrow tail: no tail cut-off (its wing trailing edge reaches z 0.14)
  macaw: { file: 'macaw.gltf.json', rig: true, shoulder: 0.09, tailZ: 0.0 },   // Meshy v2 (Dec 10): symmetric wings, feet removed, levelled 32 deg
  // Meshy models, levelled and with feet tucked by tools/level_bird.py + tools/fix_bird.py.
  // tailZ: where the tail starts behind the wings' trailing edge (measured per model).
  crane: { file: 'crane.gltf.json', rig: true, shoulder: 0.08 },
  flamingo: { file: 'flamingo.gltf.json', rig: true, shoulder: 0.09, tailZ: 0.22 },
  swallowkite: { file: 'swallowkite.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.06 },
  snowgoose: { file: 'snowgoose.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.16 },
  greyalbatross: { file: 'greyalbatross.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.17 },
  albatross: { file: 'albatross.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.1 },
  eagle: { file: 'eagle.gltf.json', rig: true, shoulder: 0.11, tailZ: 0.1, tuckFeet: 0.085, tuckY: 0.3, tuckZ: 1.6 },
  amurfalcon: { file: 'amurfalcon.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.12 },
  peregrine: { file: 'peregrine.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.12 },   // Amur falcon body re-painted as a peregrine (hunter)
  quetzal: { file: 'quetzal.gltf.json', rig: true, shoulder: 0.1, tailZ: -0.2 },   // its tail coverts start right behind the forward-swept wings   // feet folded in the file (tools/fix_bird.py)   // textured; wings jointed in the shader
  goose: { file: 'goose.gltf.json', rig: true, shoulder: 0.09, tailZ: 0.3 },   // neck straightened + feet folded in the file
  arctictern: { file: 'arctictern.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.06, legCut: 0 },   // its wing roots sit low on the body: no leg cut   // levelled, wings flattened, streamers lifted in the file
  tropicbird: { file: 'tropicbird.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.0 },   // remade from a Meshy-generated reference: two wings, black wing bars, streamers; feet removed
  beeeater: { file: 'beeeater.gltf.json', rig: true, shoulder: 0.09, tailZ: 0.06 },   // Meshy v2 (Dec 10): feet removed, levelled 33 deg
  starling: { file: 'starling.gltf.json', rig: true, shoulder: 0.09, tailZ: 0.12 },   // Meshy-generated reference; levelled, feet removed, belly slimmed
  sootyshearwater: { file: 'sootyshearwater.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.14 },   // Meshy-generated reference; levelled
  swift: { file: 'swift.gltf.json', rig: true, shoulder: 0.07, tailZ: 0.13 },   // from a common swift photo; Meshy gave four wings: lower pair removed, wings flattened and lengthened
  shorttailshearwater: { file: 'shorttailshearwater.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.14 },   // the sooty shearwater model, darkened (the two are near twins)
  dunlin: { file: 'dunlin.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.32 },   // Meshy-generated reference; levelled
  redknot: { file: 'redknot.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.32 },   // dunlin mesh re-textured from a red knot photo, shorter bill
  godwit: { file: 'godwit.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.32 },   // dunlin mesh re-textured from a godwit photo, long upturned bill
  pectoral: { file: 'pectoral.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.32 },   // dunlin mesh re-textured from a pectoral sandpiper photo
  greatsnipe: { file: 'greatsnipe.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.32 },   // dunlin mesh re-textured from a great snipe photo, long bill
  wheatear: { file: 'wheatear.gltf.json', rig: true, shoulder: 0.09, tailZ: 0.28 },   // Meshy-generated reference; levelled, feet removed, slimmed
  quelea: { file: 'quelea.gltf.json', rig: true, shoulder: 0.09, tailZ: 0.28 },   // wheatear mesh re-textured from a quelea photo
  // Built feather by feather in our own modelling kit (tools/birds), no scan and no AI generator
  // gloss: sunlight on the vanes; irid: colours that turn from gold and green to violet as the bird turns; train: a long tail that ripples
  vulture: { file: 'vulture.gltf.json', rig: true, shoulder: 0.07, gloss: 0.25 },
  pelican: { file: 'pelican.gltf.json', rig: true, shoulder: 0.065, gloss: 0.12 },
  toucan: { file: 'toucan.gltf.json', rig: true, shoulder: 0.075, gloss: 0.8, irid: 0.25 },
  magpie: { file: 'magpie.gltf.json', rig: true, shoulder: 0.08, gloss: 0.5, irid: 0.2, train: 0.05 },
  peacock: { file: 'peacock.gltf.json', rig: true, shoulder: 0.09, gloss: 0.7, irid: 1, train: 0.055 },
  siberiancrane: { file: 'siberiancrane.gltf.json', rig: true, shoulder: 0.08, tailZ: 0.3 },   // Meshy, from a Meshy-generated reference (no free flight photos exist); levelled, legs trail back
};

// the birds that came with a flat painted skin: tools/birds/relief.py gave them feathers in relief; here is how much each shines, and whose colours turn
const SHINE = { stork: 0.2, macaw: [0.55, 0.3], crane: 0.2, flamingo: 0.3, swallowkite: [0.45, 0.15], snowgoose: 0.15, greyalbatross: 0.2, albatross: 0.2, eagle: [0.35, 0.05], amurfalcon: 0.35, peregrine: 0.3, quetzal: [0.8, 1], goose: 0.18, arctictern: 0.2, tropicbird: 0.25, beeeater: [0.65, 0.6],
  starling: [0.9, 0.9], sootyshearwater: 0.3, swift: [0.4, 0.1], shorttailshearwater: 0.3, dunlin: 0.2, redknot: 0.2, godwit: 0.2, pectoral: 0.2, greatsnipe: 0.22, wheatear: 0.2, quelea: 0.25, siberiancrane: 0.15 };
for (const [k, v] of Object.entries(SHINE)) { const [gloss, irid] = Array.isArray(v) ? v : [v, 0]; Object.assign(BIRD_MODELS[k], { gloss, irid, relief: 1.25, soft: 1 }); }

// Wings and tails: since Dec 28 every bird has real flight and tail feathers, cards of their own with cut-out edges (tools/birds/feathers.py), laid
// behind the coverts of these models in the bird's own colours. The parts come with the file: 0 body, 1 wing, 2 tail, 3 legs trailing under the tail.
const cache = {};
// the model files' text, fetched once (switching birds then only decodes, without a download)
const texts = {};
// where.json: files kept somewhere else on this host (empty in the plain web build)
let where = null;
const placeOf = (file) => (where || (where = fetch(new URL('data/birds/where.json', document.baseURI)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})))).then((m) => m[file] || 'data/birds/' + file);
function fetchText(file) {
  if (!texts[file]) texts[file] = placeOf(file).then((u) => fetch(new URL(u, document.baseURI))).then((r) => { if (!r.ok) throw new Error(file); return r.text(); })
    .catch((e) => { delete texts[file]; throw e; });
  return texts[file];
}
// download every model in the background, one at a time, so a newly chosen bird appears at once
export async function prefetchBirdModels(first) {
  const files = [...new Set(Object.values(BIRD_MODELS).map((c) => c.file))];
  if (first && BIRD_MODELS[first]) files.unshift(BIRD_MODELS[first].file);
  for (const f of files) { try { await fetchText(f); } catch (e) { /* try again when it's needed */ } await new Promise((r) => setTimeout(r, 150)); }
}
// Our own glTF JSON (one mesh, data: URI buffer and JPEG) decoded here without any URL fetches,
// so a strict page security policy can't block it: base64 -> bytes -> geometry and image bitmap.
const b64 = (uri) => { const s = atob(uri.slice(uri.indexOf(',') + 1)); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
async function loadStatic(file) {
  const js = JSON.parse(await fetchText(file));
  const buf = b64(js.buffers[0].uri).buffer;
  const view = (ai, T, n) => { const a = js.accessors[ai], bv = js.bufferViews[a.bufferView]; return new T(buf, (bv.byteOffset || 0) + (a.byteOffset || 0), a.count * n); };
  const prim = js.meshes[0].primitives[0], at = prim.attributes;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(view(at.POSITION, Float32Array, 3), 3));
  if (at.NORMAL !== undefined) g.setAttribute('normal', new THREE.BufferAttribute(view(at.NORMAL, Float32Array, 3), 3));
  if (at.TEXCOORD_0 !== undefined) g.setAttribute('uv', new THREE.BufferAttribute(view(at.TEXCOORD_0, Float32Array, 2), 2));
  if (at._PART !== undefined) g.setAttribute('aPart', new THREE.BufferAttribute(view(at._PART, Float32Array, 1), 1));   // our own models say what is body, wing and tail
  if (at._AO !== undefined) g.setAttribute('aAO', new THREE.BufferAttribute(view(at._AO, Float32Array, 1), 1));   // and how much open sky each point sees
  g.userData.cut = !!(js.materials && js.materials[0].alphaMode === 'MASK');
  const ia = js.accessors[prim.indices];
  g.setIndex(new THREE.BufferAttribute(view(prim.indices, ia.componentType === 5125 ? Uint32Array : Uint16Array, 1), 1));
  try {
    const img = js.images && js.images[0];
    if (img) {
      const bmp = await createImageBitmap(new Blob([b64(img.uri)], { type: img.mimeType || 'image/jpeg' }));
      const tex = new THREE.Texture(bmp); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8; tex.needsUpdate = true;
      g.userData.map = tex;
      const rel = js.images[1];
      if (rel) { const n = new THREE.Texture(await createImageBitmap(new Blob([b64(rel.uri)], { type: rel.mimeType }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })); n.flipY = false; n.anisotropy = 8; n.needsUpdate = true; g.userData.relief = n; }
    }
  } catch (e) { console.warn('bird texture', e); }
  return g;
}
function loadRaw(file, rig) {
  if (rig) { if (!cache[file]) cache[file] = loadStatic(file).catch((e) => { delete cache[file]; throw e; }); return cache[file]; }
  if (!cache[file]) {
    cache[file] = fetchText(file)
      .then((txt) => new Promise((res, rej) => new GLTFLoader().parse(txt, '', res, rej)))
      .then((g) => {
        let mesh = null; g.scene.traverse((o) => { if (!mesh && o.isMesh) mesh = o; });
        mesh.geometry.userData.map = mesh.material && mesh.material.map;
        return mesh.geometry;
      });
  }
  return cache[file];
}

// Model detail: 1 = the full model; less (Fast quality, for laptop graphics) keeps that share of the
// triangles, simplified with meshoptimizer (same vertices, so textures and wing rigging still fit)
// How far the thinner shape may stray, as a share of the bird's size: a fixed share of the triangles suited the smooth
// birds and spoiled the finely shaped ones (the dark underside of a thin wing came through its top in black patches),
// so each bird now keeps as many triangles as it needs: 4,000 for an albatross, 10,000 for a quetzal.
let DETAIL = 1, STRAY = 0.02;
export function setBirdModelDetail(r, stray = 0.02) { DETAIL = r; STRAY = stray; }
async function thin(res) {
  if (DETAIL >= 1 || !res || !res.geometry.index) return res;
  try {
    const { MeshoptSimplifier } = await import('meshoptimizer');
    await MeshoptSimplifier.ready;
    const g = res.geometry, idx = new Uint32Array(g.index.array), P = g.attributes.position;
    const pos = P.array instanceof Float32Array && P.itemSize === 3 && !P.isInterleavedBufferAttribute ? P.array : Float32Array.from({ length: P.count * 3 }, (_, i) => P.getComponent(Math.floor(i / 3), i % 3));
    const target = Math.max(300, Math.floor(idx.length / 3 * DETAIL)) * 3;
    const [out] = MeshoptSimplifier.simplify(idx, pos, 3, target, STRAY);
    if (out.length >= 300) g.setIndex(new THREE.BufferAttribute(out, 1));
  } catch (e) { console.warn('bird simplify', e); }
  return res;
}
// a model scaled to the species' half-span S (head towards -z, like the procedural birds)
export async function birdModelGeometry(key, S) { return thin(await birdModelGeometryFull(key, S)); }
async function birdModelGeometryFull(key, S) {
  const cfg = BIRD_MODELS[key];
  if (!cfg) return null;
  const src = await loadRaw(cfg.file, cfg.rig);
  if (cfg.rig) return riggedGeometry(src, S, cfg);
  const g = src.clone();
  const pos = g.attributes.position, morphs = g.morphAttributes.position || [];
  // half-span of the model: the widest frame
  let half = 0;
  for (let i = 0; i < pos.count; i++) half = Math.max(half, Math.abs(pos.getX(i)));
  for (const m of morphs) for (let i = 0; i < pos.count; i++) half = Math.max(half, Math.abs(pos.getX(i) + (g.morphTargetsRelative ? m.getX(i) : m.getX(i) - pos.getX(i))));
  const k = S / half;
  // turn round (head to -z) and scale; morph targets are deltas, so they scale the same way
  const fix = (attr) => { const a = attr.array; for (let i = 0; i < a.length; i += 3) { a[i] *= -k; a[i + 1] *= k; a[i + 2] *= -k; } attr.needsUpdate = true; };
  g.attributes.position = pos.clone(); fix(g.attributes.position);
  g.morphAttributes.position = morphs.map((m) => { const c = m.clone(); fix(c); return c; });
  delete g.morphAttributes.normal;
  // glide pose: the frame with the widest, flattest wings
  const P = g.attributes.position, M = g.morphAttributes.position;
  let glide = 0, best = -1e9;
  M.forEach((m, f) => {
    let span = 0, tipY = 0;
    for (let i = 0; i < P.count; i++) { const x = Math.abs(P.getX(i) + m.getX(i)); if (x > span) { span = x; tipY = P.getY(i) + m.getY(i); } }
    const score = span - 2.5 * Math.abs(tipY);
    if (score > best) { best = score; glide = f; }
  });
  // recolour: black flight feathers on the rear half of the wings (judged in the glide pose)
  if (cfg.black && g.attributes.color) {
    const col = g.attributes.color.clone(); g.attributes.color = col;
    const m = M[glide], bins = {};
    const at = (i) => [P.getX(i) + m.getX(i), P.getZ(i) + m.getZ(i)];
    for (let i = 0; i < P.count; i++) { const [x, z] = at(i); const ax = Math.abs(x) / S; if (ax < 0.16) continue; const b = Math.floor(ax * 12); const e = bins[b] || (bins[b] = [1e9, -1e9]); e[0] = Math.min(e[0], z); e[1] = Math.max(e[1], z); }
    for (let i = 0; i < P.count; i++) {
      const [x, z] = at(i); const ax = Math.abs(x) / S; if (ax < 0.16) continue;
      const e = bins[Math.floor(ax * 12)], f = (z - e[0]) / Math.max(1e-6, e[1] - e[0]);
      if (f > cfg.black || ax > 0.82) col.setXYZ(i, 0.025, 0.022, 0.024);
    }
  }
  g.computeVertexNormals();
  return { geometry: g, frames: M.length, glide };
}

// Every feather bends on its own. A feather is a card of its own in the mesh, three points across and a few along, so the loose pieces of the mesh are the
// feathers. Per point: how far along the feather (0 where it is held .. 1 at its tip), how far to the side of its shaft, a number of its own, its length
function featherLife(g, part, S) {
  const n = part.count, I = g.index.array, up = new Int32Array(n).map((_, i) => i), P = g.attributes.position, out = new Float32Array(n * 4);
  const root = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let i = 0; i < I.length; i += 3) { const a = root(I[i]), b = root(I[i + 1]), c = root(I[i + 2]), m = Math.min(a, b, c); up[a] = up[b] = up[c] = m; }
  for (let i = 0, j; i < n; i = j) {
    const r = root(i); for (j = i + 1; j < n && root(j) === r; j++); const k = j - i, rows = k / 3; if ((k !== 15 && k !== 18 && k !== 21 && k !== 30) || (part.getX(i) !== 1 && part.getX(i) !== 2)) continue;
    const v = (q) => [P.getX(q), P.getY(q), P.getZ(q)], A = v(i + 1), B = v(j - 2), L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]); if (L < 0.05 * S || L > 1.2 * S) continue;
    // (its upper and its lower face have the same tip, and so the same number)
    const h = Math.sin(Math.round(B[0] / S * 70) * 12.9898 + Math.round(B[2] / S * 70) * 78.233) * 43758.5453, id = h - Math.floor(h);
    for (let q = i; q < j; q++) { const row = Math.floor((q - i) / 3), c = v(i + row * 3 + 1), e = v(q), side = (q - i) % 3 - 1; out.set([row / (rows - 1), side * Math.hypot(e[0] - c[0], e[1] - c[1], e[2] - c[2]) * (A[0] < 0 ? -1 : 1), id, L], q * 4); }
  }
  return out;
}
// A static textured model whose wings bend in the vertex shader: per vertex, aSeg = (span 0..1
// from the shoulder, side -1/+1 or 0 for the body, chord offset from the wing's mid line, 0).
function riggedGeometry(src, S, cfg) {
  const g = src.clone();
  const pos = g.attributes.position.clone(); g.attributes.position = pos;
  if (g.attributes.normal) g.attributes.normal = g.attributes.normal.clone();
  let half = 0;
  for (let i = 0; i < pos.count; i++) half = Math.max(half, Math.abs(pos.getX(i)));
  const k = S / half;
  pos.applyMatrix4(new THREE.Matrix4().makeScale(k, k, k));
  // the wing's mid-chord line (average z of the arm), the pivot for sweep and twist
  let zs = 0, zn = 0;
  for (let i = 0; i < pos.count; i++) { const ax = Math.abs(pos.getX(i)) / S; if (ax > 0.2 && ax < 0.45) { zs += pos.getZ(i); zn++; } }
  const z0 = zn ? zs / zn : 0, x0 = cfg.shoulder * S;
  // a wide tail fan reaches past the shoulders: behind the wing's trailing edge it is tail, not wing
  const tailZ = cfg.tailZ !== undefined ? cfg.tailZ * S : 1e9;
  const part = g.attributes.aPart; if (part) g.deleteAttribute('aPart');
  const isTail = (i) => part ? part.getX(i) === 2 : pos.getZ(i) > tailZ && Math.abs(pos.getX(i)) < 0.5 * S;
  // the wing hinge height: the middle of the arm (not the root, where the body's bulk sits)
  const ys = [];
  for (let i = 0; i < pos.count; i++) { const ax = Math.abs(pos.getX(i)) / S; if (ax > 0.25 && ax < 0.42 && !isTail(i)) ys.push(pos.getY(i)); }
  ys.sort((a, b) => a - b);
  const y0h = ys.length ? ys[ys.length >> 1] : 0;
  // legs, feet and the lower flanks hang below the wing near the body: they stay with the body,
  // so claws and belly never flap with the wings
  const isLeg = (i) => part ? part.getX(i) === 3 : cfg.legCut !== 0 && Math.abs(pos.getX(i)) < 0.36 * S && pos.getY(i) < y0h - 0.07 * S;
  const isWing = (i) => part ? part.getX(i) === 1 && Math.abs(pos.getX(i)) > x0 : Math.abs(pos.getX(i)) > x0 && !isTail(i) && !isLeg(i);
  // wings modelled raised (a photo taken mid-stroke): swing each wing down about its shoulder
  // so the rest pose is level, and the wing joints add the stroke from there
  if (cfg.flatten) {
    for (const side of [-1, 1]) {
      let sy = 0, sn = 0, a = 0, b = 0, c = 0, d = 0, m = 0;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) * side; if (x <= x0 || !isWing(i)) continue;
        if (x < x0 + 0.06 * S) { sy += pos.getY(i); sn++; }
        a += x; b += pos.getY(i); c += x * x; d += x * pos.getY(i); m++;
      }
      const slope = (m * d - a * b) / Math.max(1e-9, m * c - a * a), ang = -Math.atan(slope) * cfg.flatten;
      const y0 = sn ? sy / sn : 0, ca = Math.cos(ang), sa = Math.sin(ang);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) * side; if (x <= x0 || !isWing(i)) continue;
        const dx = x - x0, dy = pos.getY(i) - y0;
        pos.setX(i, side * (x0 + dx * ca - dy * sa)); pos.setY(i, y0 + dx * sa + dy * ca);
      }
    }
  }
  // tail drooping in the photo: lift it level behind its root
  if (cfg.liftTail) {
    const zt = cfg.liftTail[0] * S, ang = cfg.liftTail[1], ca = Math.cos(ang), sa = Math.sin(ang);
    let yt = 0, yn = 0;
    for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < x0 && Math.abs(pos.getZ(i) - zt) < 0.04 * S) { yt += pos.getY(i); yn++; }
    yt = yn ? yt / yn : 0;
    for (let i = 0; i < pos.count; i++) {
      const dz = pos.getZ(i) - zt; if (dz <= 0 || isWing(i) || Math.abs(pos.getX(i)) > 0.5 * S) continue;
      const k = Math.min(1, dz / (0.08 * S)), a2 = ang * k, dy = pos.getY(i) - yt;
      pos.setY(i, yt + dy * Math.cos(a2) + dz * Math.sin(a2)); pos.setZ(i, zt + dz * Math.cos(a2) - dy * Math.sin(a2));
    }
  }
  // legs: a flying bird tucks its feet back under the tail instead of letting them hang
  if (cfg.tuckFeet) {
    const yb = -cfg.tuckFeet * S, zmax = cfg.tuckZmax !== undefined ? cfg.tuckZmax * S : 1e9;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i); if (Math.abs(pos.getX(i)) > x0 || y >= yb || pos.getZ(i) > zmax) continue;
      const d = yb - y;
      pos.setY(i, yb - d * cfg.tuckY); pos.setZ(i, pos.getZ(i) + d * cfg.tuckZ);
    }
  }
  // body parts that move on their own: the tail (fans, twists to steer, bobs with the beat) and
  // the head and neck (held steady while the body heaves and rocks). aSeg.w: tail weight 0..1,
  // or minus the head weight.
  let zHead = 1e9, zLE = 1e9;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(pos.getX(i)) / S, z = pos.getZ(i);
    if (ax < 0.12 && !isWing(i)) zHead = Math.min(zHead, z);
    if (ax > 0.2 && ax < 0.35 && isWing(i)) zLE = Math.min(zLE, z);
  }
  if (zLE > 1e8) zLE = z0 - 0.1 * S;
  const zN = Math.max(zHead + 0.05 * S, zLE - 0.02 * S);   // neck base: just ahead of the wings' leading edge
  let zp = 1e9; if (part) for (let i = 0; i < pos.count; i++) if (part.getX(i) === 2) zp = Math.min(zp, pos.getZ(i));
  const zT = part ? zp : Math.min(tailZ, 0.6 * S);                       // tail root
  const near = (zc) => { const v = []; for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < 0.08 * S && Math.abs(pos.getZ(i) - zc) < 0.04 * S && !isLeg(i)) v.push(pos.getY(i)); v.sort((a, b) => a - b); return v.length ? (v[0] + v[v.length - 1]) / 2 : 0; };
  const yN = near(zN), yT = near(zT);
  const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const seg = new Float32Array(pos.count * 4);
  // the middle of the wing at each place along it: on a scythe wing (swift, tern) the tip lies far behind the arm, and
  // measured from the arm's middle its whole hand counted as trailing feathers and curled in
  const NB = 24, lo = new Float32Array(NB + 1).fill(1e9), hi = new Float32Array(NB + 1).fill(-1e9);
  for (let i = 0; i < pos.count; i++) if (isWing(i)) { const q = Math.min(NB, Math.floor((Math.abs(pos.getX(i)) - x0) / (S - x0) * NB)), z = pos.getZ(i); if (z < lo[q]) lo[q] = z; if (z > hi[q]) hi[q] = z; }
  const midAt = (u) => { const q = Math.min(NB - 1, Math.max(0, u * NB - 0.5)), a = Math.floor(q), m = (k) => (hi[k] >= lo[k] ? (lo[k] + hi[k]) / 2 : z0); return m(a) + (m(Math.min(NB - 1, a + 1)) - m(a)) * (q - a); };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), ax = Math.abs(x), z = pos.getZ(i);
    const wing = isWing(i);
    seg[i * 4] = wing ? (ax - x0) / (S - x0) : 0;
    seg[i * 4 + 1] = wing ? Math.sign(x) : 0;
    seg[i * 4 + 2] = z - z0; if (wing) seg[i * 4 + 3] = z - midAt(seg[i * 4]);      // (for a wing: how far across it)
    if (!wing && !isLeg(i)) {
      if (z > zT - 0.03 * S && ax < 0.5 * S) seg[i * 4 + 3] = sst(zT - 0.03 * S, zT + 0.12 * S, z);
      else if (z < zN) seg[i * 4 + 3] = -sst(zN, zN - Math.max(0.06 * S, (zN - zHead) * 0.6), z);
    }
  }
  g.setAttribute('aSeg', new THREE.BufferAttribute(seg, 4));
  if (src.userData.cut && part) g.setAttribute('aFl', new THREE.BufferAttribute(featherLife(g, part, S), 4));
  return { geometry: g, frames: 0, glide: 0, rig: true, map: src.userData.map, relief: src.userData.relief, ao: !!g.attributes.aAO, cut: src.userData.cut, fl: !!g.attributes.aFl, cfg, tipZ: midAt(1), x0, z0, y0: y0h, zN, yN, zT, yT };
}
// Lambert with the model's own photo texture, the wings posed by the articulated wing
export function makeRiggedModelMaterial(spec, res, S, shared) {
  const cfg = res.cfg || {};
  const mat = new THREE.MeshLambertMaterial({ map: res.map || null, side: THREE.DoubleSide, alphaTest: res.cut ? 0.4 : 0 });
  if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
  if (res.relief) { mat.normalMap = res.relief; mat.normalScale.set(cfg.relief || 0.8, -(cfg.relief || 0.8)); }
  const { uE, uW } = wingSegments(spec);
  const R = S - res.x0, f = (x) => x.toFixed(5);
  // the joint positions are written into the shader text, so each species needs its own program
  // (three.js otherwise reuses the first one compiled: same onBeforeCompile source)
  mat.customProgramCacheKey = () => 'rig:' + [res.x0, res.z0, res.y0 || 0, res.zN, res.yN, res.zT, res.yT, S, uE, uW, res.ao, cfg.gloss, cfg.irid, cfg.train, cfg.soft, res.fl].map((v) => (+v || 0).toFixed(5)).join(',');
  mat.onBeforeCompile = (sh) => {
    if (cfg.train || res.fl) sh.uniforms.uTime = (shared && shared.uTime) || { value: 0 };
    // no two birds of a flock are quite the same colour; and between body, wing and feathers less of the sky gets in
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vOwn; ${res.ao ? 'varying float vAO;' : ''}`).replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vOwn;');
    if (res.ao) sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `float skyIn = mix(0.22, 1.0, sqrt(clamp(vAO, 0.0, 1.0))); reflectedLight.indirectDiffuse *= skyIn; reflectedLight.directDiffuse *= mix(0.62, 1.0, skyIn);`);
    if (cfg.gloss) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{
        // feathers are not matt: the sun runs along the vanes, and structural colours turn with the angle you see them from
        vec3 V = normalize(vViewPosition), Nn = normalize(normal), Ls = directionalLights[0].direction; float nv = abs(dot(Nn, V)), nh = max(dot(Nn, normalize(Ls + V)), 0.0);
        vec3 al = diffuseColor.rgb${res.ao ? ' * skyIn' : ''}; float mx = max(al.r, max(al.g, al.b)), sat = (mx - min(al.r, min(al.g, al.b))) / max(mx, 0.02), cool = smoothstep(0.0, 0.25, (max(al.g, al.b) - al.r) / max(mx, 0.02));
        vec3 turn = mix(vec3(0.62, 0.80, 1.55), vec3(1.0), smoothstep(0.15, 0.62, nv)); turn = mix(turn, vec3(1.35, 1.30, 0.62), smoothstep(0.80, 1.0, nv) * 0.45); outgoingLight *= mix(vec3(1.0), turn, ${f(cfg.irid || 0)} * sat * cool);
        float up = ${cfg.soft ? 'mix(0.8, 0.0, smoothstep(0.12, 0.6, mx))' : '1.0'};      // (white plumage is bright enough)
        outgoingLight = outgoingLight * (1.0 + 0.12 * up) + al * up * (directionalLights[0].color * 0.13 * max(-dot(Nn, Ls), 0.0) + hemisphereLights[0].skyColor * 0.24);     // light comes through thin vanes, and back up from the land
        vec3 sunC = directionalLights[0].color * 0.32; outgoingLight += sunC * (al * 1.5 + 0.018) * ${f(cfg.gloss)} * (pow(nh, 14.0) * 0.8 + pow(nh, 70.0) * 0.5) + outgoingLight * ${f(cfg.gloss)} * 0.35 * pow(1.0 - nv, 3.0);${cfg.soft ? '\n        { float dk = 1.0 - smoothstep(0.02, 0.22, mx); outgoingLight += dk * (directionalLights[0].color * 0.030 * pow(nh, 5.0) + hemisphereLights[0].skyColor * (0.010 + 0.05 * pow(1.0 - nv, 2.5))); }      // black feathers shine more than they colour' : ''}
      }
      #include <opaque_fragment>`);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${cfg.train || res.fl ? 'uniform float uTime;' : ''}
        attribute vec4 aSeg; attribute vec4 aWing; attribute vec4 aWing2; attribute vec4 aWing3; attribute vec4 aWing4;
        varying vec3 vOwn; ${res.ao ? 'attribute float aAO; varying float vAO;' : ''}
        ${wingSpineGLSL(uE * R, (uW - uE) * R, Math.max(0.12 * R, R - uW * R), 0.12 * R)}
        ${res.fl ? `attribute vec4 aFl;
        // what the air does to one feather, held at its base. Pressing down, the load bends its tip up; on the way up it trails behind and turns about its shaft,
        // so the wing opens like a blind and lets the air through; and in fast or rough air its tip shivers (aWing4.w: how much)
        float feather(float hand){
          float t2 = aFl.x * aFl.x, tw = aWing2.z, rise = clamp(-tw * 3.2, 0.0, 1.0), id = aFl.z * 6.2832, ph = float(gl_InstanceID) * 2.4;
          float bend = aFl.w * t2 * (0.30 * aWing4.z * (1.0 - 0.6 * hand) + 0.012 * sin(uTime * 2.1 + id + ph) * aWing4.w);
          float turn = aFl.y * aFl.x * (0.62 * rise * (0.35 + 0.65 * hand) * (0.8 + 0.4 * aFl.z) - 0.10 * clamp(tw * 3.0, 0.0, 1.0));
          float shiver = aFl.w * t2 * aWing4.w * (0.017 * sin(uTime * (58.0 + 17.0 * aFl.z) + id + ph) + 0.009 * sin(uTime * (91.0 + 23.0 * aFl.z) + id * 3.0));
          return bend + turn + shiver; }` : ''}
        // rest-pose point p (right-wing frame, x>0) -> posed; frame columns for the normal
        vec3 poseM(vec3 p, out mat3 F){
          const float X0 = ${f(res.x0)}, Z0 = ${f(res.z0)}, Y0 = ${f(res.y0 || 0)};
          float side = aSeg.y, u = aSeg.x;
          float r = max(abs(p.x) - X0, 0.0);
          vec4 E, Sw; wAngles(aWing, aWing2, side, E, Sw); vec2 ang;
          // primaries: they fan apart (each feather swept by its place along the chord) and bend
          // up under the load of the downstroke, out towards the tips
          float fu = smoothstep(0.6, 0.97, u), ch = clamp(aSeg.w / ${f(0.12 * R)}, -1.5, 1.5);
          Sw.w += aWing4.y * ch * fu; E.w += aWing4.z * fu * (1.0 - 0.3 * ch);
          vec3 sp = vec3(X0, 0.0, 0.0) + wSpine(r, E, Sw, ang);
          float e = ang.x, s = ang.y;
          vec3 d = wDir(e, s), n0 = vec3(-sin(e), cos(e), 0.0), c = cross(d, n0);
          float tw = aWing2.z * u * u;
          vec3 c2 = c * cos(tw) + n0 * sin(tw), n2 = n0 * cos(tw) - c * sin(tw);
          F = mat3(d, n2, c2);
          vec3 q = sp + c2 * aSeg.w + n2 * (p.y - Y0) + vec3(0.0, Y0, Z0 + aSeg.z - aSeg.w);      // (across the wing it turns with the joints; how far back the wing itself curves stays as modelled)
          // the shoulder is flesh, not a hinge: near the body the wing blends into its rest shape
          float wr = smoothstep(0.0, ${f(0.16 * R)}, r);
          F = mat3(mix(vec3(1.0, 0.0, 0.0), F[0], wr), mix(vec3(0.0, 1.0, 0.0), F[1], wr), mix(vec3(0.0, 0.0, 1.0), F[2], wr));
          return mix(p, q, wr);
        }
        // tail and head: rotations about their roots, weighted along the part (aSeg.w)
        vec2 rotYZ(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
        vec3 poseBody(vec3 p, inout vec3 n){
          float w = aSeg.w;
          if (w > 0.0) {
            const float ZT = ${f(res.zT)}, YT = ${f(res.yT)}, S = ${f(S)};
            float L = max(p.z - ZT, 0.0);
            p.x *= 1.0 + aWing3.x * w * min(1.0, L / (0.25 * S));                 // fan
            vec2 yz = rotYZ(vec2(p.y - YT, p.z - ZT), -aWing3.z * w${cfg.train ? ' * 0.3' : ''});              // raise / lower
            p.y = YT + yz.x; p.z = ZT + yz.y; n.yz = rotYZ(n.yz, -aWing3.z * w${cfg.train ? ' * 0.3' : ''});
            vec2 xy = rotYZ(vec2(p.x, p.y - YT), aWing3.y * w);                    // twist to steer
            p.x = xy.x; p.y = YT + xy.y; n.xy = rotYZ(n.xy, aWing3.y * w);
            ${cfg.train ? `{ float q = L / S, ph = float(gl_InstanceID) * 1.7, g = smoothstep(0.0, 1.4, q) * q; p.y += S * ${f(cfg.train)} * g * sin(uTime * 3.1 - q * 3.4 + ph); p.x += S * g * (${f(cfg.train * 0.7)} * sin(uTime * 1.9 - q * 2.6 + ph * 1.3) - 0.10 * aWing3.y * q); }` : ''}
          } else if (w < 0.0) {
            const float ZN = ${f(res.zN)}, YN = ${f(res.yN)};
            float h = -w;
            vec2 yz = rotYZ(vec2(p.y - YN, p.z - ZN), aWing3.w * h);
            p.y = YN + yz.x + aWing4.x * h; p.z = ZN + yz.y; n.yz = rotYZ(n.yz, aWing3.w * h);
          }
          return p;
        }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        mat3 wF = mat3(1.0);
        if (aSeg.y != 0.0) {
          vec3 pr = vec3(abs(position.x), position.y, position.z);
          vec3 q = poseM(pr, wF);
          vec3 nr = vec3(objectNormal.x * aSeg.y, objectNormal.y, objectNormal.z);
          nr = wF * nr; nr.x *= aSeg.y; objectNormal = nr;
        } else if (aSeg.w != 0.0) { vec3 nb = objectNormal; poseBody(position, nb); objectNormal = nb; }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float id = float(gl_InstanceID); vec3 k = fract(sin(vec3(id * 12.9898 + 1.3, id * 78.233 + 4.1, id * 39.425 + 2.7)) * 43758.5453) - 0.5; vOwn = 1.0 + 0.13 * k.x + 0.05 * vec3(k.y, 0.0, k.z); ${res.ao ? 'vAO = aAO;' : ''} }
        if (aSeg.y != 0.0) {
          mat3 F2; vec3 pr = vec3(abs(position.x), position.y, position.z);${res.fl ? ' if (aFl.w > 0.0) pr.y += feather(smoothstep(0.45, 0.8, aSeg.x));' : ''}
          vec3 q = poseM(pr, F2); q.x *= aSeg.y; transformed = q;
        } else if (aSeg.w != 0.0) { vec3 nb = vec3(0.0, 1.0, 0.0), pt = position;${res.fl ? ' if (aFl.w > 0.0) pt.y += 0.7 * aFl.w * aFl.x * aFl.x * aWing4.w * (0.016 * sin(uTime * (47.0 + 13.0 * aFl.z) + aFl.z * 6.2832 + float(gl_InstanceID)) + 0.02 * sin(uTime * 2.6 + float(gl_InstanceID)));' : ''} transformed = poseBody(pt, nb); }`);
    weathered(sh);
  };
  return mat;
}

// what the weather does to feathers (x: wet, y: snow on the back), set by the sky and shared by every bird
export const BIRD_WX = { value: new THREE.Vector2() };
// how large one dot of the picture is a metre away (main.js): a wing seen edge-on, a flamingo's neck or legs, are never drawn thinner than that
export const BIRD_PX = { value: 0 };
function weathered(sh) {
  sh.uniforms.uBirdWx = BIRD_WX; sh.uniforms.uBirdPx = BIRD_PX;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBirdPx;').replace('#include <project_vertex>', `
    #ifdef USE_INSTANCING
    { float bs = length(instanceMatrix[0].xyz), bz = -(modelViewMatrix * instanceMatrix * vec4(transformed, 1.0)).z, grow = max(0.0, uBirdPx * bz * 0.5 - 0.012 * bs) * (abs(aSeg.y) > 0.5 ? 1.0 : 0.12); transformed += normalize(objectNormal) * min(grow, 0.35) / max(bs, 1e-3); }
    #endif
    #include <project_vertex>`);
  // far off, where a dot of the screen covers many of the picture's, the gaps between feathers close up, or a small bird would look like lace
  // (and a wing right before the eye, which would fill the picture as a dark fan, dissolves instead)
  sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
    if (vViewPosition.z < ${NEARB} && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(${NEARB} * 0.74, ${NEARB}, vViewPosition.z)) discard;
    #if defined(USE_ALPHATEST) && defined(USE_MAP)
    { vec2 ts = vec2(textureSize(map, 0)), ax = dFdx(vMapUv) * ts, ay = dFdy(vMapUv) * ts; float far = max(0.0, 0.5 * log2(max(dot(ax, ax), dot(ay, ay)) + 1e-6)); if (diffuseColor.a * (1.0 + 0.45 * far) < alphaTest) discard; diffuseColor.a = 1.0; }
    #endif`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uBirdWx;').replace('#include <opaque_fragment>', `
    if (uBirdWx.x + uBirdWx.y > 0.01) {
      vec3 wN = normalize(normal), wV = normalize(vViewPosition), wU = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), wS = hemisphereLights[0].skyColor; float wy = dot(wN, wU), wn = abs(dot(wN, wV));
      // wet: the colours deepen, and a film of water shines with the sky, most where you look along it
      outgoingLight *= 1.0 - 0.26 * uBirdWx.x; outgoingLight += wS * uBirdWx.x * (0.035 * max(wy, 0.0) + 0.30 * pow(1.0 - wn, 4.0)) + directionalLights[0].color * uBirdWx.x * 0.10 * pow(max(dot(wN, normalize(directionalLights[0].direction + wV)), 0.0), 60.0);
      // snow lies on what faces the sky
      outgoingLight = mix(outgoingLight, (wS * 0.9 + directionalLights[0].color * 0.22) * 0.8, uBirdWx.y * 0.5 * smoothstep(0.80, 0.99, wy));
    }
    #include <opaque_fragment>`);
}

// The models are painted with flat vertex colours. This material lays natural plumage over them,
// generated from each point's position on the bird (so it follows the anatomy, whatever the
// model's UV map): small overlapping contour feathers on the body and head, rows of rounded
// covert feathers on the inner wing, long flight feathers with pale shafts, fine barbs and
// shadowed overlaps towards the wingtips, soft sheen and light glowing through backlit wings.
// The fine detail fades with distance so it never shimmers.
export function makeBirdModelMaterial(S) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uS = { value: S };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
      .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\nvLocal = transformed;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLocal; uniform float uS;
        float fh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
        float fn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(fh(i), fh(i + vec2(1.0, 0.0)), u.x), mix(fh(i + vec2(0.0, 1.0)), fh(i + vec2(1.0, 1.0)), u.x), u.y); }
        // overlapping feathers laid like scales (tip towards +y of q): tone per feather, a
        // shadowed overlap line, a paler fringe at the rounded tip
        float plumes(vec2 q, float detail){
          float row = floor(q.y);
          q.x += fh(vec2(row, 3.0)) + 0.35 * fn(q * 0.31);             // rows don't line up
          vec2 f = fract(q), id = floor(q);
          float w = 0.9 + 0.25 * fh(id + 2.0);                          // feathers of slightly different sizes
          float tipY = 0.7 + 0.24 * cos((f.x - 0.5) * 3.0 / w) + 0.05 * (fh(id + 9.0) - 0.5);
          float body = 1.0 - smoothstep(tipY - 0.08, tipY + 0.04, f.y);
          float under = smoothstep(tipY - 0.04, tipY + 0.1, f.y) * (1.0 - smoothstep(tipY + 0.1, tipY + 0.45, f.y));
          float fr = smoothstep(tipY - 0.25, tipY - 0.05, f.y) * body;
          float round = 1.0 - 0.22 * pow(abs(f.x - 0.5) * 2.0, 2.0);      // each feather rounded, lit in the middle
          float t = (0.86 + 0.28 * fh(id + 5.0)) * mix(1.0, round, body) * (1.0 - 0.28 * under) * (1.0 + 0.16 * fr);
          return mix(1.0, t, detail);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 L = vLocal / uS;                         // position on the bird, in half-wingspans
          float ax = abs(L.x);
          float wing = smoothstep(0.1, 0.18, ax);
          float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          // body and head: small contour feathers, tips pointing back (+z is towards the tail)
          vec2 bq = vec2(L.x * 75.0, L.z * 55.0 + L.y * 30.0);
          float pb = plumes(bq, 1.0 - smoothstep(0.25, 0.7, length(fwidth(bq))));
          // inner wing: rows of rounded covert feathers, tips pointing to the trailing edge
          vec2 cq = vec2(ax * 17.0, L.z * 10.0 + 0.4 * fn(vec2(ax * 5.0, 1.0)));
          float pc = plumes(cq, 1.0 - smoothstep(0.25, 0.7, length(fwidth(cq))));
          // flight feathers: long vanes running front-to-back across the outer wing (and the
          // dark trailing feathers), unevenly wide, each with a pale shaft and fine barbs
          float fs = ax * 14.0 + L.z * 1.2 + 0.5 * sin(ax * 9.0) + 0.25 * fn(vec2(ax * 30.0, 2.0));
          float ff = fract(fs), fid = fh(vec2(floor(fs), 7.0));
          float nearF = 1.0 - smoothstep(0.3, 0.9, fwidth(fs));
          float shaft = 1.0 - smoothstep(0.0, 0.06, abs(ff - 0.45));
          float barbs = 0.5 + 0.5 * sin((L.z * 160.0 + abs(ff - 0.45) * 12.0) * 3.14159);
          float pf = (0.9 + 0.2 * fid) * (1.0 - 0.32 * smoothstep(0.7, 1.0, ff) * nearF) * (1.0 - 0.06 * barbs * nearF * nearF);
          float flight = wing * max(smoothstep(0.45, 0.7, ax), 1.0 - smoothstep(0.08, 0.2, lum));
          vec3 c = diffuseColor.rgb;
          c *= mix(pb, mix(pc, pf, flight), wing);
          c = mix(c, c * 1.5 + 0.03, shaft * flight * 0.4 * nearF);
          // a little natural variation in tone over the whole bird
          c *= 0.93 + 0.14 * fn(L.xz * 9.0 + L.y * 4.0);
          diffuseColor.rgb = c;
        }`)
      .replace('#include <opaque_fragment>', `
        // soft satin sheen of feathers, and sunlight glowing through backlit wings
        {
          vec3 V = normalize(vViewPosition);
          float rimL = pow(1.0 - abs(dot(normalize(vNormal), -V)), 3.0);
          outgoingLight += diffuseColor.rgb * rimL * 0.12;
        }
        #include <opaque_fragment>`);
    weathered(sh);
  };
  return mat;
}

// shared lights for the model birds (the rest of the scene uses its own shaders); kept in step
// with the sky's sun and sky colours every frame
const _bn = new THREE.Vector3();
export function makeBirdLights(scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.target.position.set(0, 0, 0);
  scene.add(hemi, sun, sun.target);
  return {
    update(u, bounce, at) {
      const s = u.uSunColor.value, k = u.uSkyColor.value, d = u.uSunDir.value;
      sun.position.copy(d); sun.color.setRGB(s.x, s.y, s.z); sun.intensity = 0.72 * Math.PI * 0.55;
      hemi.color.setRGB(k.x, k.y, k.z); hemi.groundColor.setRGB(k.x * 0.45, k.y * 0.45, k.z * 0.4);
      // by night the moonlit land (snow above all) lights a bird too: dark, but not a hole in the picture
      const P = u.uPhotoLight && u.uPhotoLight.value, nt = u.uNight ? u.uNight.value : 0; if (P && nt > 0) { const q = 0.6 * nt; hemi.color.r += P.x * q * 0.8; hemi.color.g += P.y * q * 0.8; hemi.color.b += P.z * q * 0.8; hemi.groundColor.r += P.x * q; hemi.groundColor.g += P.y * q; hemi.groundColor.b += P.z * q; }
      // by day the land below lights the underside in its own colour: green over meadows, warm over rock, bright over snow (bounce.js)
      if (bounce && at && at.x !== undefined && bounce.at(at.x, at.z, _bn)) { const q = 0.85 * bounce.k, sn = u.uSunColor.value, g = hemi.groundColor, m = (a, b) => a * (1 - q) + b * q; g.setRGB(m(g.r, k.x * 0.2 + _bn.x * (sn.x * 0.62 + k.x)), m(g.g, k.y * 0.2 + _bn.y * (sn.y * 0.62 + k.y)), m(g.b, k.z * 0.18 + _bn.z * (sn.z * 0.62 + k.z))); }
      hemi.intensity = 0.9 * Math.PI * 0.62;
    },
  };
}
