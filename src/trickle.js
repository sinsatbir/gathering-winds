// Pictures go to the graphics chip in small pieces, a little with every frame, instead of one big lump that makes the flight stutter
import * as THREE from 'three';
const jobs = []; let R = null, budget = 900e3, unit = 0;
export const trickle = { left: () => jobs.length, moved: 0, setBudget: (b) => { budget = b; } };
const bind = (target, tex) => { const gl = R.getContext(); if (!unit) unit = gl.TEXTURE0 + R.capabilities.maxTextures - 1; R.state.activeTexture(unit); R.state.bindTexture(target, tex); };

// a packed picture (BC1 or ETC, with its smaller copies) as a texture of its own; ready when the last piece is in
export function trickleTexture(renderer, t, aniso) {
  R = renderer; const gl = renderer.getContext(), M = t.mipmaps, tex = gl.createTexture(), f = t.format === THREE.RGB_S3TC_DXT1_Format ? renderer.extensions.get('WEBGL_compressed_texture_s3tc').COMPRESSED_RGB_S3TC_DXT1_EXT : renderer.extensions.get('WEBGL_compressed_texture_etc').COMPRESSED_RGB8_ETC2;
  bind(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, M.length, f, M[0].width, M[0].height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const X = renderer.extensions.get('EXT_texture_filter_anisotropic'); if (X && aniso > 1) gl.texParameterf(gl.TEXTURE_2D, X.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, renderer.capabilities.getMaxAnisotropy()));
  const e = new THREE.ExternalTexture(tex); e.image = { width: M[0].width, height: M[0].height }; e.dispose = () => { gl.deleteTexture(tex); THREE.Texture.prototype.dispose.call(e); };
  return new Promise((ok) => jobs.push({ gl, f, M, k: M.length - 1, y: 0, tex, layer: -1, ok: () => ok(e) }));
}
// the same into layer i of an array texture that exists already
export function trickleLayer(renderer, array, i, t) {
  R = renderer; const p = renderer.properties.get(array); if (!p.__webglTexture) return null; const gl = renderer.getContext(), f = array.format === THREE.RGB_S3TC_DXT1_Format ? renderer.extensions.get('WEBGL_compressed_texture_s3tc').COMPRESSED_RGB_S3TC_DXT1_EXT : renderer.extensions.get('WEBGL_compressed_texture_etc').COMPRESSED_RGB8_ETC2;
  return new Promise((ok) => jobs.push({ gl, f, M: t.mipmaps, k: t.mipmaps.length - 1, y: 0, tex: p.__webglTexture, layer: i, ok }));
}
// once a frame
export function trickleStep() {
  let left = budget; trickle.moved = 0;
  while (jobs.length && left > 0) {
    const J = jobs[0], m = J.M[J.k], w = m.width, h = m.height, row = ((w + 3) >> 2) * 8, rows = (h + 3) >> 2, n = Math.min(rows - J.y, Math.max(1, Math.floor(left / row))), d = new Uint8Array(m.data.buffer, m.data.byteOffset + J.y * row, n * row), y = J.y * 4, hh = Math.min(h - y, n * 4), T = J.layer < 0 ? J.gl.TEXTURE_2D : J.gl.TEXTURE_2D_ARRAY;
    bind(T, J.tex); if (J.layer < 0) J.gl.compressedTexSubImage2D(T, J.k, 0, y, w, hh, J.f, d); else J.gl.compressedTexSubImage3D(T, J.k, 0, y, J.layer, w, hh, 1, J.f, d);
    left -= n * row; trickle.moved += n * row; J.y += n; if (J.y >= rows) { J.y = 0; if (--J.k < 0) { jobs.shift(); J.M = null; J.ok(); } }
  }
}
