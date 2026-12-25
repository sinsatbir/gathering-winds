// Compresses a photo tile to the graphics chip's own block format (BC1 / DXT1, 4 bits per pixel)
// with a full set of mipmaps, off the main thread. The chip then reads 8x less memory per pixel
// than an uncompressed photo, which matters most on built-in laptop graphics.
//
// Encoder: for each 4x4 block, the colours' main direction (a few power iterations on the colour
// covariance), the two end colours along it (565), and the nearest of the four palette colours
// for each pixel.

function downsample(src, w, h) {
  const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1), dst = new Uint8ClampedArray(w2 * h2 * 4);
  for (let y = 0; y < h2; y++) {
    const y0 = Math.min(h - 1, y * 2), y1 = Math.min(h - 1, y * 2 + 1);
    for (let x = 0; x < w2; x++) {
      const x0 = Math.min(w - 1, x * 2), x1 = Math.min(w - 1, x * 2 + 1);
      const a = (y0 * w + x0) * 4, b = (y0 * w + x1) * 4, c = (y1 * w + x0) * 4, d = (y1 * w + x1) * 4, o = (y * w2 + x) * 4;
      dst[o] = (src[a] + src[b] + src[c] + src[d] + 2) >> 2;
      dst[o + 1] = (src[a + 1] + src[b + 1] + src[c + 1] + src[d + 1] + 2) >> 2;
      dst[o + 2] = (src[a + 2] + src[b + 2] + src[c + 2] + src[d + 2] + 2) >> 2;
      dst[o + 3] = 255;
    }
  }
  return dst;
}

const px = new Float32Array(48);
function encodeBC1(src, w, h) {
  const bw = Math.max(1, (w + 3) >> 2), bh = Math.max(1, (h + 3) >> 2);
  const out = new Uint8Array(bw * bh * 8);
  let o = 0;
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    // gather the block (edge pixels repeat on tiny mip levels)
    let mr = 0, mg = 0, mb = 0;
    for (let j = 0; j < 4; j++) {
      const y = Math.min(h - 1, by * 4 + j);
      for (let i = 0; i < 4; i++) {
        const x = Math.min(w - 1, bx * 4 + i), s = (y * w + x) * 4, k = (j * 4 + i) * 3;
        px[k] = src[s]; px[k + 1] = src[s + 1]; px[k + 2] = src[s + 2];
        mr += src[s]; mg += src[s + 1]; mb += src[s + 2];
      }
    }
    mr /= 16; mg /= 16; mb /= 16;
    // covariance and its main axis
    let rr = 0, rg = 0, rb = 0, gg = 0, gb = 0, bb = 0;
    for (let k = 0; k < 48; k += 3) {
      const r = px[k] - mr, g = px[k + 1] - mg, b = px[k + 2] - mb;
      rr += r * r; rg += r * g; rb += r * b; gg += g * g; gb += g * b; bb += b * b;
    }
    let vr = 0.9, vg = 1, vb = 0.7;
    for (let it = 0; it < 4; it++) {
      const nr = rr * vr + rg * vg + rb * vb, ng = rg * vr + gg * vg + gb * vb, nb = rb * vr + gb * vg + bb * vb;
      const l = Math.max(Math.abs(nr), Math.abs(ng), Math.abs(nb)) || 1;
      vr = nr / l; vg = ng / l; vb = nb / l;
    }
    const vl = Math.hypot(vr, vg, vb) || 1; vr /= vl; vg /= vl; vb /= vl;
    let tmin = 1e9, tmax = -1e9;
    for (let k = 0; k < 48; k += 3) {
      const t = (px[k] - mr) * vr + (px[k + 1] - mg) * vg + (px[k + 2] - mb) * vb;
      if (t < tmin) tmin = t; if (t > tmax) tmax = t;
    }
    // inset the ends a little (fewer pixels sit right at the extremes)
    const ins = (tmax - tmin) / 32; tmin += ins; tmax -= ins;
    const q = (r, g, b) => {
      const R = Math.max(0, Math.min(31, Math.round(r * 31 / 255))), G = Math.max(0, Math.min(63, Math.round(g * 63 / 255))), B = Math.max(0, Math.min(31, Math.round(b * 31 / 255)));
      return (R << 11) | (G << 5) | B;
    };
    let c0 = q(mr + vr * tmax, mg + vg * tmax, mb + vb * tmax), c1 = q(mr + vr * tmin, mg + vg * tmin, mb + vb * tmin);
    if (c0 < c1) { const t = c0; c0 = c1; c1 = t; }
    let idx = 0;
    if (c0 !== c1) {
      // c0 > c1: the four-colour mode
      const e = (c) => [((c >> 11) & 31) * 255 / 31, ((c >> 5) & 63) * 255 / 63, (c & 31) * 255 / 31];
      const a = e(c0), b = e(c1);
      const P = [a, b, [(2 * a[0] + b[0]) / 3, (2 * a[1] + b[1]) / 3, (2 * a[2] + b[2]) / 3], [(a[0] + 2 * b[0]) / 3, (a[1] + 2 * b[1]) / 3, (a[2] + 2 * b[2]) / 3]];
      for (let p = 15; p >= 0; p--) {
        const k = p * 3; let best = 0, bd = 1e12;
        for (let n = 0; n < 4; n++) {
          const dr = px[k] - P[n][0], dg = px[k + 1] - P[n][1], db = px[k + 2] - P[n][2], d = dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
          if (d < bd) { bd = d; best = n; }
        }
        idx = (idx << 2) | best;
      }
    }
    out[o] = c0 & 255; out[o + 1] = c0 >> 8; out[o + 2] = c1 & 255; out[o + 3] = c1 >> 8;
    out[o + 4] = idx & 255; out[o + 5] = (idx >>> 8) & 255; out[o + 6] = (idx >>> 16) & 255; out[o + 7] = (idx >>> 24) & 255;
    o += 8;
  }
  return out;
}

self.onmessage = (e) => {
  const { id, bitmap } = e.data;
  try {
    const w = bitmap.width, h = bitmap.height;
    const cv = new OffscreenCanvas(w, h), cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(bitmap, 0, 0); bitmap.close();
    let src = cx.getImageData(0, 0, w, h).data, lw = w, lh = h;
    const mips = [], transfer = [];
    for (;;) {
      const data = encodeBC1(src, lw, lh);
      mips.push({ data, width: lw, height: lh }); transfer.push(data.buffer);
      if (lw === 1 && lh === 1) break;
      src = downsample(src, lw, lh); lw = Math.max(1, lw >> 1); lh = Math.max(1, lh >> 1);
    }
    self.postMessage({ id, mips, width: w, height: h }, transfer);
  } catch (err) { self.postMessage({ id, error: String(err) }); }
};
