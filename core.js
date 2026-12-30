// Geometry core for the ball marker maker. Millimetres, Z up, the underside at z = 0.
// Picture tracing, mesh repair and the file writers come from Clicker maker.

import { SHAPES, PATTERNS } from './shapes.js';
export function contours(field, w, h, level = .5) {
  const W = w + 2, H = h + 2, f = new Float32Array(W * H);
  for (let y = 0; y < h; y++) f.set(field.subarray(y * w, y * w + w), (y + 1) * W + 1);
  const next = new Map(), pts = new Map();
  const T = (x, y) => (y * W + x) * 2, L = (x, y) => (y * W + x) * 2 + 1;
  const put = (k, x, y, a, b, vert) => {
    if (pts.has(k)) return;
    const t = Math.min(.999, Math.max(.001, (level - a) / (b - a)));
    pts.set(k, vert ? [x - 1, y + t - 1] : [x + t - 1, y - 1]);
  };
  const table = { 1: 'LT', 14: 'TL', 2: 'TR', 13: 'RT', 4: 'RB', 11: 'BR', 8: 'BL', 7: 'LB', 3: 'LR', 12: 'RL', 6: 'TB', 9: 'BT', 5: 'LTRB', 10: 'TRBL' };
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const i = y * W + x, a = f[i], b = f[i + 1], c = f[i + W + 1], d = f[i + W];
    const s = table[(a > level) | (b > level) << 1 | (c > level) << 2 | (d > level) << 3];
    if (!s) continue;
    const key = { T: T(x, y), L: L(x, y), R: L(x + 1, y), B: T(x, y + 1) };
    for (let j = 0; j < s.length; j += 2) next.set(key[s[j]], key[s[j + 1]]);
    for (const e of s) {
      if (e === 'T') put(key.T, x, y, a, b, false);
      if (e === 'B') put(key.B, x, y + 1, d, c, false);
      if (e === 'L') put(key.L, x, y, a, d, true);
      if (e === 'R') put(key.R, x + 1, y, b, c, true);
    }
  }
  const out = [];
  while (next.size) {
    const start = next.keys().next().value, loop = [];
    let k = start;
    while (next.has(k)) { loop.push(pts.get(k)); const n = next.get(k); next.delete(k); k = n; }
    if (loop.length > 5) out.push(loop);
  }
  return out;
}

// Gaussian-like blur of any strength: three box passes with fractional edges, so the cost doesn't grow with the size
function blur(mask, w, h, sigma) {
  let a = Float32Array.from(mask), b = new Float32Array(w * h);
  if (sigma < .2) return a;
  const R = (Math.sqrt(4 * sigma * sigma + 1) - 1) / 2, r = Math.floor(R), f = R - r, norm = 1 / (2 * R + 1);
  const line = (src, dst, from, step, len) => {
    const at = i => i < 0 || i >= len ? 0 : src[from + i * step]; let sum = 0; for (let i = -r; i <= r; i++) sum += at(i);
    for (let i = 0; i < len; i++) { dst[from + i * step] = (sum + f * (at(i - r - 1) + at(i + r + 1))) * norm; sum += at(i + r + 1) - at(i - r); }
  };
  for (let p = 0; p < 3; p++) { for (let y = 0; y < h; y++) line(a, b, y * w, 1, w); for (let x = 0; x < w; x++) line(b, a, x, w, h); }
  return a;
}
const loopArea = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a / 2); };

const lab = (r, g, b) => {     // OKLab, scaled so 1 is roughly one RGB step
  const l = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  r = l(r); g = l(g); b = l(b);
  const L = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), M = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), S = Math.cbrt(.0883 * r + .2817 * g + .63 * b);
  return [255 * (.2105 * L + .7936 * M - .0041 * S), 255 * (1.978 * L - 2.4286 * M + .4506 * S), 255 * (.0259 * L + .7828 * M - .8087 * S)];
};
const hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

// img: {data,width,height}. o: {bg:'auto'|'keep', tol, colors, shape:'follow'|'round'|'circle'}
export function traceImage(img, o) {
  const { data, width: w, height: h } = img, n = w * h, fg = new Uint8Array(n).fill(1);
  let clear = 0;
  for (let i = 0; i < n; i++) if (data[i * 4 + 3] < 128) clear++;
  const hasAlpha = clear > n * .01;
  let note = '';
  // how far edges are evened out, in pixels: more for small pictures that had to be enlarged, less for lettering, which is sharp to begin with
  const long = Math.max(w, h), sigma = (long / 800 * (.5 + (o.smooth ?? 3) * .85) + (Math.min(9, img.up || 1) - 1) * .95) * (img.sharp ? .4 : 1), speck = (long * .006) ** 2;
  const trace = field => contours(field, w, h).filter(l => loopArea(l) > speck);
  if (hasAlpha) for (let i = 0; i < n; i++) fg[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
  else if (o.bg !== 'keep') {
    const edge = [];
    for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
    for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
    const med = c => edge.map(i => data[i * 4 + c]).sort((a, b) => a - b)[edge.length >> 1];
    const B = [med(0), med(1), med(2)], t2 = o.tol * o.tol * 3;
    const near = i => (data[i * 4] - B[0]) ** 2 + (data[i * 4 + 1] - B[1]) ** 2 + (data[i * 4 + 2] - B[2]) ** 2 <= t2;
    const q = edge.filter(near);
    for (const i of q) fg[i] = 0;
    while (q.length) {
      const i = q.pop(), x = i % w;
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
        if (j >= 0 && j < n && fg[j] && near(j)) { fg[j] = 0; q.push(j); }
    }
    let left = 0; for (const v of fg) left += v;
    if (left < n * .01) { fg.fill(1); note = 'Nothing was left after removing the background, so the whole picture is used. Lower the background setting.'; }
  }
  let polys;
  if (o.shape !== 'follow') {      // the colours have to follow the crop as well as the outline
    const m = Math.min(w, h), r = o.shape === 'circle' ? m / 2 : m * .16, hx = o.shape === 'circle' ? 0 : w / 2 - r, hy = o.shape === 'circle' ? 0 : h / 2 - r;
    for (let i = 0; i < n; i++) if (Math.hypot(Math.max(0, Math.abs(i % w + .5 - w / 2) - hx), Math.max(0, Math.abs((i / w | 0) + .5 - h / 2) - hy)) > r) fg[i] = 0;
  }
  if (o.shape === 'follow') polys = trace(blur(hasAlpha ? Float32Array.from(fg, (_, i) => data[i * 4 + 3] / 255) : fg, w, h, sigma));
  else {
    const cx = w / 2, cy = h / 2, p = [];
    if (o.shape === 'circle') {
      const r = Math.min(w, h) / 2;
      for (let i = 0; i < 96; i++) p.push([cx + r * Math.cos(i * Math.PI / 48), cy + r * Math.sin(i * Math.PI / 48)]);
    } else {
      const r = Math.min(w, h) * .16;
      for (const [sx, sy, a] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let i = 0; i <= 12; i++) {
        const t = (a + i * 7.5) * Math.PI / 180;
        p.push([cx + sx * (w / 2 - r) + r * Math.cos(t), cy + sy * (h / 2 - r) + r * Math.sin(t)]);
      }
    }
    polys = [p];
  }
  // colours
  const px = [], K = o.colors;
  for (let i = 0; i < n; i++) if (fg[i]) px.push(i);
  const L = new Float32Array(n * 3);
  for (const i of px) L.set(lab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]), i * 3);
  const regions = [];
  if (px.length && K > 0) {
    const step = Math.max(1, Math.floor(px.length / 8000)), s = px.filter((_, i) => i % step === 0);
    const d2 = (i, c) => (L[i * 3] - c[0]) ** 2 + (L[i * 3 + 1] - c[1]) ** 2 * 2 + (L[i * 3 + 2] - c[2]) ** 2 * 2;
    const at = i => [L[i * 3], L[i * 3 + 1], L[i * 3 + 2]];
    const m = [0, 1, 2].map(c => s.reduce((a, i) => a + L[i * 3 + c], 0) / s.length);
    let C = [at(s.reduce((a, i) => d2(i, m) < d2(a, m) ? i : a, s[0]))];
    // farthest first, weighted so that a few stray pixels do not win a colour
    while (C.length < K) {
      const dist = s.map(i => Math.min(...C.map(c => d2(i, c))));
      const order = dist.map((d, i) => [d, i]).sort((a, b) => b[0] - a[0]);
      const pick = order[Math.floor(order.length * .015)];
      if (pick[0] < 60) break;
      C.push(at(s[pick[1]]));
    }
    const near = i => { let b = 0, bd = 1e12; C.forEach((c, k) => { const d = d2(i, c); if (d < bd) { bd = d; b = k; } }); return b; };
    for (let it = 0; it < 12; it++) {
      const sum = C.map(() => [0, 0, 0, 0]);
      for (const i of s) { const t = sum[near(i)]; t[0] += L[i * 3]; t[1] += L[i * 3 + 1]; t[2] += L[i * 3 + 2]; t[3]++; }
      C = C.map((c, k) => sum[k][3] ? sum[k].slice(0, 3).map(v => v / sum[k][3]) : c);
    }
    const id = new Int8Array(n).fill(-1);
    for (const i of px) id[i] = near(i);
    // Every colour, and the empty background, gets a soft map. A colour's edge runs where it draws level with its strongest
    // neighbour, so two colours share exactly one smooth line, and the thin blended fringe between them disappears.
    const soft = C.map((_, k) => blur(Uint8Array.from(id, v => v === k ? 1 : 0), w, h, sigma)); soft.push(blur(Uint8Array.from(fg, v => 1 - v), w, h, sigma));
    const best = new Float32Array(n), next = new Float32Array(n), who = new Int8Array(n).fill(-1);
    soft.forEach((f, k) => { for (let i = 0; i < n; i++) { const v = f[i]; if (v > best[i]) { next[i] = best[i]; best[i] = v; who[i] = k; } else if (v > next[i]) next[i] = v; } });
    C.forEach((c, k) => {
      const field = new Float32Array(n), rgb = [0, 0, 0]; let cnt = 0, seen = 0;
      for (let i = 0; i < n; i++) { field[i] = .5 + (soft[k][i] - (who[i] === k ? next[i] : best[i])) / 2; if (who[i] === k) seen++; if (id[i] === k) { cnt++; for (let j = 0; j < 3; j++) rgb[j] += data[i * 4 + j]; } }
      if (seen < n * .0008) return;
      const p = trace(field);
      if (p.length) regions.push({ color: hex(rgb.map(v => v / cnt)), light: c[0], area: seen, polys: p });
    });
    regions.sort((a, b) => b.light - a.light);     // lightest first, darkest on top when stepped
  }
  const flip = ps => ps.map(p => p.map(([x, y]) => [x, h - y]));
  return { kind: 'flat', outline: flip(polys), regions: regions.map(r => ({ color: r.color, polys: flip(r.polys) })), note };
}

export function makeCore(M) {
  const { Manifold, CrossSection, Mesh } = M;
  let pool = [];
  const isObj = r => r && typeof r === 'object' && typeof r.delete === 'function';
  const keep = r => { if (isObj(r)) pool.push(r); else if (Array.isArray(r)) r.forEach(x => isObj(x) && pool.push(x)); return r; };
  for (const cls of [Manifold, CrossSection]) {
    const inst = Object.getOwnPropertyNames(cls.prototype).includes('translate') ? cls.prototype : Object.getPrototypeOf(cls.prototype);   // where the real methods live
    for (const [o, names] of [[inst, null], [cls, ['cube', 'cylinder', 'sphere', 'union', 'hull', 'extrude', 'revolve', 'levelSet', 'square', 'circle', 'evenOdd', 'nonZero', 'difference', 'intersection']]]) {
      for (const k of names || Object.getOwnPropertyNames(o)) {
        const d = Object.getOwnPropertyDescriptor(o, k);
        if (!d || typeof d.value !== 'function' || !d.writable || ['constructor', 'delete', 'isDeleted', 'deleteLater', 'clone', 'isAliasOf'].includes(k)) continue;
        const f = d.value; o[k] = function (...a) { return keep(f.apply(this, a)); };
      }
    }
  }
  const sweep = (held = []) => { const s = new Set(held); for (const p of pool) if (!s.has(p)) try { p.isDeleted?.() || p.delete(); } catch { } pool = []; };
  function meshToSolid(pos, detail = 130) {
    const n = pos.length / 3, box = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
    for (let i = 0; i < pos.length; i++) { const v = pos[i], a = i % 3; if (!isFinite(v)) throw Error('This model has broken coordinates in it.'); if (v < box.min[a]) box.min[a] = v; if (v > box.max[a]) box.max[a] = v; }
    const span = Math.max(...[0, 1, 2].map(a => box.max[a] - box.min[a]));
    if (!(span > 0)) throw Error('This model is empty.');
    const s = 100 / span, q = new Float32Array(pos.length), mid = [0, 1, 2].map(a => (box.min[a] + box.max[a]) / 2);
    for (let i = 0; i < pos.length; i++) q[i] = (pos[i] - mid[i % 3]) * s;
    const map = new Map(), verts = [], tri = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      const k = Math.round(q[i * 3] * 5e3) + ',' + Math.round(q[i * 3 + 1] * 5e3) + ',' + Math.round(q[i * 3 + 2] * 5e3);
      let v = map.get(k); if (v === undefined) { v = verts.length / 3; map.set(k, v); verts.push(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]); }
      tri[i] = v;
    }
    const T = []; for (let i = 0; i < n; i += 3) if (tri[i] !== tri[i + 1] && tri[i + 1] !== tri[i + 2] && tri[i] !== tri[i + 2]) T.push(tri[i], tri[i + 1], tri[i + 2]);
    let vol = 0;
    const P = i => [verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]];
    for (let i = 0; i < T.length; i += 3) { const a = P(T[i]), b = P(T[i + 1]), c = P(T[i + 2]); vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
    if (vol < 0) for (let i = 0; i < T.length; i += 3) [T[i], T[i + 1]] = [T[i + 1], T[i]];
    try {
      const m = new Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(T) });
      m.merge();
      const r = keep(new Manifold(m));
      if (!r.isEmpty() && r.volume() > 1) return { solid: r, repaired: false };
    } catch { }
    return { solid: remesh(verts, T, detail), repaired: true };
  }

  // Rebuild a leaky mesh: vote inside/outside along three axes, then wrap a smooth surface round it.
  function remesh(v, T, N) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < v.length; i++) { lo[i % 3] = Math.min(lo[i % 3], v[i]); hi[i % 3] = Math.max(hi[i % 3], v[i]); }
    const c = 100 / N, org = lo.map(x => x - 2.5 * c), D = lo.map((x, a) => Math.ceil((hi[a] - x) / c) + 5), [nx, ny, nz] = D, stride = [1, nx, nx * ny];
    const occ = new Float32Array(nx * ny * nz);
    for (let ax = 0; ax < 3; ax++) {
      const u = (ax + 1) % 3, w = (ax + 2) % 3, col = new Map(), j1 = .00137, j2 = .00219;
      for (let t = 0; t < T.length; t += 3) {
        const A = T[t] * 3, B = T[t + 1] * 3, C = T[t + 2] * 3;
        const g = (i, a, j) => (v[i + a] - org[a]) / c - .5 + j;
        const au = g(A, u, j1), aw = g(A, w, j2), bu = g(B, u, j1), bw = g(B, w, j2), cu = g(C, u, j1), cw = g(C, w, j2);
        const det = (bu - au) * (cw - aw) - (cu - au) * (bw - aw); if (!det) continue;
        for (let p = Math.max(0, Math.ceil(Math.min(au, bu, cu))); p <= Math.max(au, bu, cu) && p < D[u]; p++) for (let q = Math.max(0, Math.ceil(Math.min(aw, bw, cw))); q <= Math.max(aw, bw, cw) && q < D[w]; q++) {
          const s = ((p - au) * (cw - aw) - (cu - au) * (q - aw)) / det, r = ((bu - au) * (q - aw) - (p - au) * (bw - aw)) / det;
          if (s < 0 || r < 0 || s + r > 1) continue;
          const z = g(A, ax, 0) * (1 - s - r) + g(B, ax, 0) * s + g(C, ax, 0) * r, k = p * 4096 + q;
          col.has(k) ? col.get(k).push(z) : col.set(k, [z]);
        }
      }
      for (const [k, zs] of col) {
        zs.sort((a, b) => a - b);
        if (zs.length % 2) continue;
        const b = ((k / 4096) | 0) * stride[u] + (k % 4096) * stride[w];
        for (let i = 0; i < zs.length; i += 2) for (let z = Math.max(0, Math.ceil(zs[i])); z <= zs[i + 1] && z < D[ax]; z++) occ[b + z * stride[ax]]++;
      }
    }
    let a = occ.map(x => x >= 2 ? 1 : 0);
    for (const s of stride) { const b = new Float32Array(a.length); for (let i = s; i < a.length - s; i++) b[i] = (a[i - s] + 2 * a[i] + a[i + s]) / 4; a = b; }
    const f = p => {
      const x = (p[0] - org[0]) / c - .5, y = (p[1] - org[1]) / c - .5, z = (p[2] - org[2]) / c - .5;
      const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
      if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return -.5;
      const fx = x - i, fy = y - j, fz = z - k, o = i + j * nx + k * nx * ny, m = (s, t, e) => s + (t - s) * e;
      return m(m(m(a[o], a[o + 1], fx), m(a[o + nx], a[o + nx + 1], fx), fy), m(m(a[o + nx * ny], a[o + nx * ny + 1], fx), m(a[o + nx * ny + nx], a[o + nx * ny + nx + 1], fx), fy), fz) - .5;
    };
    const r = Manifold.levelSet(f, { min: org, max: org.map((x, i) => x + D[i] * c) }, c * 1.1);
    if (r.isEmpty() || r.volume() < 50) throw Error('This model has no closed volume, only loose surfaces, so it can’t become a solid. Try exporting it as a watertight STL.');
    return r.simplify ? r.simplify(.06) : r;
  }


  /* ---------- helpers ---------- */
  const cs = (p, rule = 'EvenOdd') => p.length ? (rule === 'NonZero' ? CrossSection.nonZero(p) : CrossSection.evenOdd(p)) : CrossSection.square([1, 1]).intersect(CrossSection.square([1, 1]).translate([9, 9]));
  const none = () => cs([]);
  const ex = (c, z0, z1) => c.extrude(z1 - z0).translate([0, 0, z0]);
  const uni = a => a.length === 1 ? a[0] : Manifold.union(a);
  const circ = (r, x = 0, y = 0) => { const c = CrossSection.circle(r, 72); return x || y ? c.translate([x, y]) : c; };
  const grow = (c, d) => Math.abs(d) < .001 ? c : c.offset(d, 'Round', 2, 64);
  const area2 = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
  const filled = c => cs(c.toPolygons().filter(p => area2(p) > 0), 'NonZero');
  const spin = (x, y, a) => { a *= Math.PI / 180; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };
  const r1 = v => Math.round(v * 10) / 10;

  // Walk an outline and drop n (or every "gap" mm) evenly spaced points: [x, y, angle of the outward direction]
  function walk(c, gap, n) {
    const out = [];
    for (const loop of c.toPolygons()) {
      if (area2(loop) < 0) continue;
      const L = loop.map((p, i) => { const q = loop[(i + 1) % loop.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); }), sum = L.reduce((a, b) => a + b, 0), k = n || Math.max(3, Math.round(sum / gap));
      // start from the topmost point, so the spacing is symmetrical
      let top = 0; loop.forEach((p, i) => { if (p[1] > loop[top][1] + 1e-4) top = i; });
      let i = top, used = 0;
      for (let j = 0; j < k; j++) { const at = j * sum / k; while (used + L[i] < at - 1e-9) { used += L[i]; i = (i + 1) % loop.length; } const p = loop[i], q = loop[(i + 1) % loop.length], t = L[i] ? (at - used) / L[i] : 0; out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, Math.atan2(-(q[0] - p[0]), q[1] - p[1])]); }
    }
    return out;
  }

  // Upright solid with its top and bottom edges chamfered or rounded
  function bevel(c, h, top, bottom, round) {
    top = Math.min(top, h * .48); bottom = Math.min(bottom, h * .48);
    if (top < .05 && bottom < .05) return ex(c, 0, h);
    const steps = round ? 7 : 1, rings = [];
    if (bottom >= .05) for (let i = 0; i <= steps; i++) { const t = i / steps; rings.push(round ? [bottom * (1 - Math.sin(t * Math.PI / 2)), bottom * (1 - Math.cos(t * Math.PI / 2))] : [bottom * (1 - t), bottom * t]); } else rings.push([0, 0]);
    if (top >= .05) for (let i = 0; i <= steps; i++) { const t = i / steps; rings.push(round ? [top * (1 - Math.cos(t * Math.PI / 2)), h - top + top * Math.sin(t * Math.PI / 2)] : [top * t, h - top + top * t]); } else rings.push([0, h]);
    const lv = rings.filter((r, i) => !i || r[1] - rings[i - 1][1] > 1e-4);
    const parts = c.decompose().map(part => {
      const loops = part.toPolygons(), hullArea = part.hull().area(), want = part.area() * h;
      if (loops.length === 1 && hullArea - part.area() < .02 * hullArea * .1) {
        const pts = []; for (const [d, z] of lv) { const o = part.offset(-d, 'Miter', 2); for (const l of o.toPolygons()) for (const q of l) pts.push([q[0], q[1], z]); }
        return Manifold.hull(pts);
      }
      // Loft: move every point in along its corner direction, and join the rings
      try {
        const V = [], F = [], base = [];
        const n = loops.reduce((a, l) => a + l.length, 0);
        const nor = loops.map(l => l.map((p, i) => { const a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length]; let u = [p[1] - a[1], a[0] - p[0]], v = [b[1] - p[1], p[0] - b[0]]; const lu = Math.hypot(...u) || 1, lw = Math.hypot(...v) || 1; u = u.map(x => x / lu); v = v.map(x => x / lw); const k = 1 + u[0] * v[0] + u[1] * v[1]; const q = Math.max(k, .35); return [(u[0] + v[0]) / q, (u[1] + v[1]) / q]; }));
        for (const [d, z] of lv) loops.forEach((l, a) => l.forEach((p, i) => V.push(p[0] - nor[a][i][0] * d, p[1] - nor[a][i][1] * d, z)));
        for (let k = 0; k < lv.length - 1; k++) { let o = 0; for (const l of loops) { for (let i = 0; i < l.length; i++) { const a = k * n + o + i, b = k * n + o + (i + 1) % l.length; F.push(a, b, b + n, a, b + n, a + n); } o += l.length; } }
        const at = k => { let j = k * n; return loops.map(l => l.map(() => { const q = [V[j * 3], V[j * 3 + 1]]; j++; return q; })); }, last = (lv.length - 1) * n;
        for (const t of M.triangulate(at(0), -1)) F.push(t[0], t[2], t[1]);
        for (const t of M.triangulate(at(lv.length - 1), -1)) F.push(last + t[0], last + t[1], last + t[2]);
        const m = keep(new Manifold(new Mesh({ numProp: 3, vertProperties: new Float32Array(V), triVerts: new Uint32Array(F) }))), v = m.volume();
        if (v > want * .7 && v < want * 1.001 && m.decompose().length === 1) return m;
      } catch { }
      const a = [];
      for (let i = 0; i < lv.length - 1; i++) { const o = grow(part, -Math.max(lv[i][0], lv[i + 1][0]) * .98); if (!o.isEmpty()) a.push(ex(o, lv[i][1] - (i ? .01 : 0), lv[i + 1][1])); }
      return uni(a);
    });
    return uni(parts);
  }

  // the marker's plain outline, before any key loop or grip is added
  function outlineOf(d, art) {
    let c;
    if (d.shape === 'art') {
      const l = d.layers.find(l => l.side !== 'back' && art[l.id] && !l.hidden && art[l.id].kind !== 'none');
      if (!l) c = circ(50);
      else {
        c = filled(flatOf(l, art[l.id])); const g = d.artGap;
        c = filled(grow(grow(c, g + 1.5), -1.5));
        const bits = c.decompose(); if (bits.length > 1) c = filled(grow(CrossSection.union(bits.map(b => b.hull())), .1)).decompose().length > 1 ? c.hull() : c;
        return c.simplify(.01).rotate(0);
      }
    } else { const s = SHAPES.find(s => s[0] === d.shape) || SHAPES[0]; c = cs(s[3](d), 'NonZero'); }
    let b = c.bounds(); const w = b.max[0] - b.min[0], h = b.max[1] - b.min[1], k = d.size / Math.max(w, h), centred = ['heart', 'crest', 'shield', 'pin', 'pennant', 'tee', 'clover', 'green'].includes(d.shape);
    c = centred ? c.translate([-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2]) : c;
    c = c.scale([k, k]);
    const r = d.corner; if (r > .05 && !['circle', 'oval', 'squircle', 'tag'].includes(d.shape)) { let q = grow(c, -r); if (!q.isEmpty()) { q = grow(q, r); if (['star', 'seal', 'scallop', 'clover', 'gear', 'tee', 'pennant'].includes(d.shape)) q = grow(grow(q, r * .6), -r * .6); if (q.decompose().length === 1) c = q; } }
    b = c.bounds(); const again = d.size / Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1]); if (again > 1.002) c = c.scale([again, again]);
    return (d.turn ? c.rotate(d.turn) : c).simplify(.004);
  }

  // artwork as a flat shape, placed on the marker
  const place = (l, c) => { if (l.rot) c = c.rotate(l.rot); if (l.side === 'back') c = c.mirror([1, 0]); return c.translate([l.side === 'back' ? -l.x : l.x, l.y]); };
  function flatOf(l, a, loops = a.outline) {
    if (a.kind === 'solid') { const m = solidOf(l, a); return m.project().translate([l.x, l.y]); }
    let c = cs(loops); if (c.isEmpty()) return c;
    if (a.unit !== 'mm') { const k = l.size / Math.max(a.w, a.h); c = c.translate([-a.w / 2, -a.h / 2]).scale([l.flip ? -k : k, k]); } else if (a.k) c = c.scale([a.k, a.k]);
    if (l.bold) c = grow(c, l.bold);
    return place(l, c.simplify(.006));
  }
  function solidOf(l, a) {
    let m = a.solid.scale(l.size / 100).rotate([l.rx || 0, l.ry || 0, 0]).rotate([0, 0, l.rot || 0]); const flat = (l.flat ?? 100) / 100; if (flat !== 1) m = m.scale([1, 1, flat]);
    const b = m.boundingBox(); return m.translate([-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2, -b.min[2]]);
  }

  // Photo relief: a height map as a closed block, brightness turned into height
  function photoOf(l, a, T) {
    const N = 170, k = l.size / Math.max(a.w, a.h), nx = Math.max(8, Math.round(N * a.w / Math.max(a.w, a.h))), ny = Math.max(8, Math.round(N * a.h / Math.max(a.w, a.h))), V = [], F = [], g = a.gray, W = a.gw, H = a.gh;
    for (const top of [1, 0]) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const u = i / (nx - 1), v = j / (ny - 1); let z = 0; if (top) { const q = g[Math.round((1 - v) * (H - 1)) * W + Math.round((l.flip ? 1 - u : u) * (W - 1))]; z = .16 + (l.invert ? 1 - q : q) * Math.max(.05, l.h - .16); } V.push((u - .5) * a.w * k, (v - .5) * a.h * k, z); }
    const n = nx * ny, id = (i, j) => j * nx + i;
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const A = id(i, j), B = id(i + 1, j), C = id(i + 1, j + 1), D = id(i, j + 1); F.push(A, B, C, A, C, D, A + n, C + n, B + n, A + n, D + n, C + n); }
    const side = (q, p) => F.push(p, p + n, q, q, p + n, q + n);
    for (let i = 0; i < nx - 1; i++) { side(id(i + 1, 0), id(i, 0)); side(id(i, ny - 1), id(i + 1, ny - 1)); }
    for (let j = 0; j < ny - 1; j++) { side(id(0, j), id(0, j + 1)); side(id(nx - 1, j + 1), id(nx - 1, j)); }
    return keep(new Manifold(new Mesh({ numProp: 3, vertProperties: new Float32Array(V), triVerts: new Uint32Array(F) }))).rotate([0, 0, l.rot || 0]).translate([l.x, l.y, T]);
  }

  const mesh = m => { const g = m.getMesh(), k = g.numProp, n = g.vertProperties.length / k, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] = g.vertProperties[i * k + a]; return { pos, idx: new Uint32Array(g.triVerts), volume: m.volume() }; };

  /* ---------- the marker ---------- */
  function build(d, art) {
    const issues = [], say = (text, fix, label, soft) => issues.push({ text, fix, label, soft });
    let P = [], round = false; const T = d.thick, C = d.colors, magOn = d.magnet !== 'none' && d.stem === 'none', magT = magOn ? d.magT + (d.magnet === 'sealed' ? .15 : .1) : 0, floor = d.magnet === 'sealed' ? .4 : 0;
    const modelLayer = d.shape === 'model' ? d.layers.find(l => l.type === 'model' && art[l.id]?.kind === 'solid') : null;
    let O, top = T, model = null;
    if (modelLayer) { const b = solidOf(modelLayer, art[modelLayer.id]).translate([0, 0, -(modelLayer.sink || 0)]).trimByPlane([0, 0, 1], 0); model = b; O = filled(b.project()); top = b.boundingBox().max[2]; }
    else { if (d.shape === 'model') say('Add a 3D model in Artwork to use it as the whole marker.', null, null); O = outlineOf(d, art); }
    const plainO = O;
    if (!model && d.grip) { const R = d.gripSize / 2, q = walk(O, d.gripSize * 1.55).map(([x, y, a]) => circ(R, x + Math.cos(a) * R * .35, y + Math.sin(a) * R * .35)); O = O.subtract(CrossSection.union(q)); }
    let hole = null;
    if (d.loop) { const [ux, uy] = spin(1, 0, d.loopAngle), R = d.size; let far = 0; for (const l of O.toPolygons()) for (const [x, y] of l) { const s = x * uy - y * ux; if (Math.abs(s) < R * .06) far = Math.max(far, x * ux + y * uy); } const at = far + d.loopHole / 2 - .4, c = circ(d.loopHole / 2 + 2, ux * at, uy * at), root = circ(d.loopHole / 2 + 2, ux * (at - 3), uy * (at - 3)); O = O.add(CrossSection.hull([c, root])); hole = circ(d.loopHole / 2, ux * at, uy * at); }

    const rimSolid = !model && (d.rim === 'plain' || d.rim === 'double'), rimH = rimSolid ? d.rimH : 0, e = d.edgeStyle === 'sharp' ? 0 : d.edge;
    let base, pins = []; if (d.stem !== 'none') pins = spikesAt(d, plainO);
    if (model) base = d.loop ? model.add(ex(O.subtract(plainO), 0, Math.min(3, top))) : model;
    else base = bevel(O, T + rimH, e, e * .7, d.edgeStyle === 'round');
    // A domed top: part of a ball standing on the flat marker. Snap-in carriers need a small ledge for the clips to hold.
    const domed = d.dome > 0 && !model, ledge = !domed ? 0 : d.rim !== 'none' ? (rimSolid ? d.rimW * (d.rim === 'double' ? 2.4 : 1) : e + d.rimW + .2) : d.holder !== 'none' && snaps(d) ? 1.6 : 0; let ball = null, cap = null;
    if (domed) {
      const foot = ledge ? grow(plainO, -ledge) : plainO, R = Math.max(...foot.toPolygons().flat().map(q => Math.hypot(q[0], q[1]))), H = Math.max(.6, R * d.dome / 100), S = (R * R + H * H) / (2 * H), z = T + H - S;
      ball = { S, z, foot, solid: o => Manifold.sphere(S + o, 160).translate([0, 0, z]), at: (x, y) => z + Math.sqrt(Math.max(0, S * S - x * x - y * y)) }; cap = ex(foot, T - .6, 99).intersect(ball.solid(0)); top = T + H;
      if (!ledge) base = bevel(O, T + 9, e, e * .7, d.edgeStyle === 'round').trimByPlane([0, 0, -1], -T);
    }
    const shell = cap ? base.add(cap) : base; const lip = domed ? ledge + 1 : d.rim === 'none' ? e + .15 : e * .4 + d.rimW, F = grow(plainO, -lip), addPart = (id, name, color, m) => { if (m && !m.isEmpty() && m.volume() > .01) P.push({ id, name, color, m }); };
    if (rimSolid) {
      const inner = grow(O, -d.rimW); let ring = base.subtract(ex(inner, -1, 99)); const up = ring.trimByPlane([0, 0, 1], rimH ? T : T - .6);      // a rim with no height is set into the face as a band of colour
      base = base.subtract(ex(inner, T, 99));
      const whole = d.rimSide, r = whole ? ring : up; base = base.subtract(r); 
      let rr = r;
      if (d.rim === 'double') { const a = grow(plainO, -d.rimW - d.rimW * .7), b = grow(a, -Math.max(.6, d.rimW * .5)); const band = a.subtract(b); if (rimH) rr = r.add(ex(band, T, T + rimH * .75)); else { const q = ex(band, T - .6, T); base = base.subtract(q); rr = r.add(q); } }
      addPart('base', 'Base', C.base, base); addPart('rim', 'Rim', C.rim, rr);
    } else {
      addPart('base', 'Base', C.base, base);
      if (!model && d.rim !== 'none') {
        const mid = grow(plainO, -(e + d.rimW / 2 + .1)), w = d.rimW; let c = null;
        if (d.rim === 'beads') c = CrossSection.union(walk(mid, w * 1.35).map(([x, y]) => circ(w * .5, x, y)));
        if (d.rim === 'rope') c = CrossSection.union(walk(mid, w * .95).map(([x, y, a]) => CrossSection.square([w * 1.15, w * .52], true).rotate(a * 180 / Math.PI + 38).translate([x, y]))).intersect(grow(plainO, -e - .05));
        if (d.rim === 'ticks') c = CrossSection.union(walk(mid, 0, 60).map(([x, y, a], i) => CrossSection.square([i % 5 ? w * .55 : w, i % 5 ? .5 : .95], true).rotate(a * 180 / Math.PI).translate([x, y])));
        if (c) put(c, 'rim', 'Rim', C.rim, d.rimH ? 'raised' : 'inlay', d.rimH || .6);
      }
    }
    if (cap) { const b = P.find(p => p.id === 'base'); if (b) b.m = b.m.add(cap); round = true; }
    function cutAll(tool) { P = P.map(p => ({ ...p, m: p.m.subtract(tool) })); }
    function put(c, id, name, color, mode, h, back) {
      if (c.isEmpty() || c.area() < .02) return false;
      const zt = model ? top : T;
      if (mode === 'cut') { cutAll(ex(c, -20, 99)); return true; }
      if (back) { h = Math.min(h, T - .4); const q = ex(c, 0, h); cutAll(ex(c, -1, h)); if (mode !== 'engrave') addPart(id, name, color, q); return true; }
      if (cap && ball && round) {      // follow the curve
        const col = ex(c, T, 99), up = mode === 'raised', q = up ? col.intersect(ball.solid(h)).subtract(ball.solid(0)) : col.intersect(ball.solid(0)).subtract(ball.solid(-h));
        cutAll(col.subtract(ball.solid(up ? 0 : -h))); if (mode !== 'engrave') addPart(id, name, color, q); return !q.isEmpty();
      }
      if (mode === 'raised') { cutAll(ex(c, zt, 99)); addPart(id, name, color, ex(c, zt, zt + h)); return true; }
      h = Math.min(h, T - .4); cutAll(ex(c, zt - h, 99)); if (mode !== 'engrave') addPart(id, name, color, ex(c, zt - h, zt)); return true;
    }

    if (!model && d.pattern !== 'none' && !F.isEmpty()) {
      const [, label, make] = PATTERNS.find(q => q[0] === d.pattern), R = d.size * .75, g = make(R, d.patSize, d.patWeight, d.patSeed);
      if (g.dimples && ball) {      // spread evenly over the ball, on a grid of triangles like a real one
        const r = d.patSize * .46, dep = Math.min(d.patDepth, r * .7), B = (r * r + dep * dep) / (2 * dep), t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
        const n = Math.max(1, Math.round(Math.sqrt(Math.max(1, 4 * Math.PI * ball.S ** 2 / (.866 * d.patSize ** 2) - 2) / 10))), seen = new Map(), tilt = d.patAngle * Math.PI / 180, dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), wall = grow(ball.foot, .05).toPolygons(), inside = (x, y) => { let s = false; for (const l of wall) for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > y) !== (l[j][1] > y) && x < (l[j][0] - l[i][0]) * (y - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) s = !s; return s; };
        for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) for (let c = b + 1; c < 12; c++) if (dist(V[a], V[b]) < 2.1 && dist(V[b], V[c]) < 2.1 && dist(V[a], V[c]) < 2.1) for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
          const k = n - i - j, p = [0, 1, 2].map(q => (V[a][q] * i + V[b][q] * j + V[c][q] * k)), m = Math.hypot(...p), [x0, y0, z0] = p.map(v => v / m), [x, y] = [x0 * Math.cos(tilt) - y0 * Math.sin(tilt), x0 * Math.sin(tilt) + y0 * Math.cos(tilt)]; seen.set([x, y, z0].map(v => v.toFixed(3)).join(), [x, y, z0]);
        }
        const shape = Manifold.sphere(B, 40).trimByPlane([0, 0, -1], B - dep * 1.6), far = ball.S + B - dep, tools = [...seen.values()].filter(([x, y, z]) => z * ball.S + ball.z > T + r + .3 && inside(x * ball.S, y * ball.S)).map(([x, y, z]) => shape.rotate([0, Math.acos(Math.max(-1, Math.min(1, z))) * 180 / Math.PI, 0]).rotate([0, 0, Math.atan2(y, x) * 180 / Math.PI]).translate([x * far, y * far, z * far + ball.z]));
        if (tools.length) cutAll(uni(tools));
      } else if (g.dimples) {
        const r = d.patSize * .46, dep = Math.min(d.patDepth, r * .7), S = (r * r + dep * dep) / (2 * dep), inside = grow(F, -r * .55), b = inside.isEmpty() ? null : inside, balls = [];
        if (b) { const ball = Manifold.sphere(S, 40), hit = b.toPolygons(), inP = (x, y) => { let s = false; for (const l of hit) for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > y) !== (l[j][1] > y) && x < (l[j][0] - l[i][0]) * (y - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) s = !s; return s; }; for (const [x, y] of g.dimples) { const [X, Y] = spin(x, y, d.patAngle); if (inP(X, Y)) balls.push(ball.translate([X, Y, T + S - dep])); } }
        if (balls.length) cutAll(uni(balls));
      } else {
        let loops = g;
        if (g.field) { const n = 260, f = new Float32Array(n * n), st = 2 * R / (n - 1); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) f[j * n + i] = g.field(i * st - R, j * st - R); loops = contours(f, n, n).filter(l => l.length > 8).map(l => l.map(([x, y]) => [x * st - R, y * st - R])); }
        const c = cs(loops, g.field ? 'EvenOdd' : 'NonZero').simplify(.01).rotate(d.patAngle).intersect(F);
        put(c, 'pattern', label, C.pattern, d.patMode, d.patDepth);
      }
    }
    const sight = () => {
      if (d.sight === 'none' || model) return; const w = d.sightW, L = d.size * d.sightL / 100, q = (W, H, x = 0, y = 0) => CrossSection.square([W, H], true).translate([x, y]); let c;
      const g = d.sightGap;
      if (d.sight === 'line') c = q(L, w);
      if (d.sight === 'triple') c = q(L, w).add(q(L, w * .55, 0, g)).add(q(L, w * .55, 0, -g));
      if (d.sight === 'rails') c = q(L, w, 0, g).add(q(L, w, 0, -g));
      if (d.sight === 'cross') c = q(L, w).add(q(w, L));
      if (d.sight === 'arrow') { const a = Math.max(3, w * 3.2); c = q(L - a, w, -a / 2, 0).add(cs([[[L / 2, 0], [L / 2 - a * 1.1, a * .62], [L / 2 - a * 1.1, -a * .62]]], 'NonZero')); }
      if (d.sight === 'dots') { const a = []; for (let x = 0; x <= L / 2; x += w * 2.4) { a.push(circ(w * .72, x, 0)); if (x) a.push(circ(w * .72, -x, 0)); } c = CrossSection.union(a); }
      if (d.sight === 'chevrons') { const a = []; for (let x = -L / 2 + 2; x < L / 2 - 1; x += w * 2.6 + 1.2) a.push(cs([[[x, g], [x + w * 1.4, g], [x + w * 1.4 + g, 0], [x + w * 1.4, -g], [x, -g], [x + g, 0]].reverse()], 'NonZero')); c = CrossSection.union(a); }
      c = c.rotate(d.sightAngle).translate([0, d.sightY]).intersect(d.sightEdge ? grow(plainO, -e - .1) : F);
      put(c, 'sight', 'Sight line', C.sight, d.sightMode, d.sightH + (d.sightEdge && d.sightMode === 'raised' ? rimH : 0));
    };
    if (d.sightUnder) sight();

    for (const l of model ? d.layers.filter(l => l.side === 'back') : d.layers) {
      const a = art[l.id]; if (!a || l.hidden || a.kind === 'none') continue;
      const back = l.side === 'back', zone = l.clip === false ? grow(plainO, back ? -.3 : -Math.max(.2, e)) : back ? grow(plainO, -Math.max(.6, e)) : l.type === 'image' && d.rim === 'plain' && !domed ? grow(plainO, -d.rimW) : F, id = 'L:' + l.id, col = i => l.colors?.[i] || a.regions?.[i]?.color || C.text;
      if (a.kind === 'solid') {
        if (back) continue;
        const m0 = solidOf(l, a).translate([l.x, l.y, (ball ? ball.at(l.x, l.y) : T) - (l.sink || 0)]), m = (ball ? m0.subtract(ball.solid(0)) : m0).trimByPlane([0, 0, 1], T).intersect(l.clip === false ? ex(CrossSection.square([500, 500], true), -1, 200) : ex(zone, -1, 200));
        if (m.isEmpty()) { say(`${l.name} sits below the surface. Raise it or make it bigger.`, null); continue; }
        cutAll(m); addPart(id, l.name, col(0), m); continue;
      }
      if (l.mode === 'photo' && a.gray && !back && ball) { say('Photo relief needs a flat top. Choose another style for the picture, or flatten the marker.', { dome: 0 }, 'Make the top flat'); continue; }
      if (l.mode === 'photo' && a.gray && !back) { const c = cs(a.outline), k = l.size / Math.max(a.w, a.h), z = place(l, c.translate([-a.w / 2, -a.h / 2]).scale([l.flip ? -k : k, k])).intersect(zone); if (z.isEmpty()) continue; const m = photoOf(l, a, T).intersect(ex(z, T - 1, 99)); cutAll(ex(z, T, 99)); addPart(id, l.name, col(0), m); continue; }
      const regs = a.regions, mode = back && !['engrave', 'cut'].includes(l.mode) ? 'inlay' : l.mode; let any = false;
      if (mode === 'engrave' || mode === 'cut') any = put(flatOf(l, a).intersect(zone), id, l.name, col(0), mode, l.h, back);
      else regs.forEach((r, i) => { const c = flatOf(l, a, r.polys).intersect(zone); if (put(c, id + ':' + i, regs.length > 1 ? `${l.name} ${i + 1}` : l.name, col(i), mode === 'stepped' ? 'raised' : mode, mode === 'stepped' ? l.h * (i + 1) : l.h, back)) any = true; });
      if (!any) say(`${l.name} falls outside the marker, so it won’t print.`, { layer: l.id, x: 0, y: 0 }, 'Centre it');
    }
    if (!d.sightUnder) sight();

    // Coloured blocks round the edge, like a poker chip. They run the full height, so they take over whatever is there.
    if (d.spots && !model) {
      const big = grow(O, 1), band = big.subtract(grow(plainO, -d.spotD)), w = d.spotW, tool = ex(CrossSection.union(walk(plainO, 0, d.spots).map(([x, y, a]) => CrossSection.square([d.spotD * 2 + 3, w], true).rotate(a * 180 / Math.PI).translate([x, y]))).intersect(band), -1, 99);
      const got = P.filter(p => p.id === 'base' || p.id === 'rim').map(p => p.m.intersect(tool)); P = P.map(p => p.id === 'base' || p.id === 'rim' ? { ...p, m: p.m.subtract(tool) } : p); addPart('spots', 'Edge blocks', C.spots, uni(got));
    }
    if (hole) cutAll(ex(hole, -5, 99));

    const hi0 = Math.max(...P.map(p => p.m.isEmpty() ? 0 : p.m.boundingBox().max[2]));
    // underneath
    let magnet = null, pause = 0;
    if (magOn) {
      const r = d.magD / 2 + d.magFit / 2, z0 = d.magnet === 'sealed' ? floor : -1, z1 = floor + magT;
      cutAll(ex(circ(r), z0, z1)); magnet = { r: d.magD / 2, t: d.magT, z: floor }; if (d.magnet === 'sealed') pause = r1(Math.ceil(z1 / .2 - .01) * .2);
      const deep = Math.max(0, d.pattern !== 'none' && (d.patMode !== 'raised' || d.pattern === 'dimples') ? d.patDepth : 0, d.sight !== 'none' && d.sightMode !== 'raised' ? d.sightH : 0, ...d.layers.filter(l => !l.hidden && l.side !== 'back' && ['inlay', 'engrave'].includes(l.mode) && l.type !== 'model').map(l => l.h)), need = r1(Math.ceil((z1 + deep + .8) * 5) / 5);
      if (!model && !ball && T < need - .01) say(`The magnet needs a thicker marker: ${need} mm leaves a solid skin over it.`, { thick: need }, `Make it ${need} mm`);
      let room = 1e9; for (const l of plainO.toPolygons()) for (let i = 0; i < l.length; i++) { const [x, y] = l[i], [X, Y] = l[(i + 1) % l.length], q = (X - x) ** 2 + (Y - y) ** 2, t = q ? Math.max(0, Math.min(1, -(x * (X - x) + y * (Y - y)) / q)) : 0; room = Math.min(room, Math.hypot(x + (X - x) * t, y + (Y - y) * t)); }
      if (room < r + .9) { const fit = Math.floor((room - .9) * 2 - d.magFit); say('The magnet comes too close to the edge of this shape.', fit >= 3 ? { magD: fit } : { magnet: 'none' }, fit >= 3 ? `Use a ${fit} mm magnet` : 'Leave it out'); }
      if (d.layers.some(l => l.side === 'back' && !l.hidden && Math.hypot(l.x, l.y) < r) && d.magnet === 'open') say('The magnet pocket cuts through the art on the back.', { magnet: 'sealed' }, 'Seal it inside');
    }
    if (d.stem !== 'none' && !pins.length) say('This shape is too narrow for spikes that wide.', { stemD: 2 }, 'Use thinner spikes');
    else if (d.stem !== 'none') {
      const L = d.stemL, r = d.stemD / 2, at = pins, tip = Math.min(L * .6, r * 3.2);
      const one = Manifold.cylinder(L - tip + .6, r, r, 32).translate([0, 0, -(L - tip)]).add(Manifold.cylinder(tip, .35, r, 32).translate([0, 0, -L])).add(Manifold.cylinder(1, r, r + 1, 32).translate([0, 0, -1]));
      const s = uni(at.map(([x, y]) => one.translate([x, y, 0]))); const b = P.find(p => p.id === 'base'); if (b) b.m = b.m.add(s);
      if (ball) say('A domed marker prints flat side down, so it can’t have spikes. A magnet works well instead.', { stem: 'none', magnet: 'open' }, 'Use a magnet');
      else if (model || hi0 > T + .01) say('With spikes underneath, this prints face down, so the top needs to be flat.', model ? null : { flat: true }, 'Make the top flat', true);
    }

    const parts = P.filter(p => p.m && !p.m.isEmpty() && p.m.volume() > .01).map(p => ({ id: p.id, name: p.name, color: p.color, ...mesh(p.m) }));
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of P) { if (p.m.isEmpty()) continue; const b = p.m.boundingBox(); for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], b.min[a]); hi[a] = Math.max(hi[a], b.max[a]); } }
    const dims = [0, 1, 2].map(a => r1(hi[a] - lo[a])), b = P.find(p => p.id === 'base');
    if (P.length && d.layers.some(l => l.mode === 'cut' && !l.hidden)) { const n = uni(P.map(p => p.m)).decompose().filter(m => m.volume() > .3).length; if (n > 1) say('The cut-out leaves loose pieces that will drop out, like the middle of an O.', null, null); }

    const holder = d.holder !== 'none' && !model ? carrier(d, plainO, T, C, say, d.loop ? grow(O, .3) : null, T + rimH, e, pins, shell) : [];
    const res = { parts, holder, dims, issues, magnet, magnet2: !!magnet && holder.length > 0 && !snaps(d), pause, top, T, base: { lo, hi }, volume: parts.reduce((a, p) => a + p.volume, 0), hvol: holder.reduce((a, p) => a + p.volume, 0) };
    sweep(Object.values(art).map(a => a?.solid).filter(Boolean)); return res;
  }
  const polarPts = (n, r) => Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 + i * 2 * Math.PI / n; return [Math.cos(a) * r, Math.sin(a) * r]; });

  /* ---------- something to carry it in: the marker drops into a cup and a second magnet holds it ---------- */
  // where the three spikes (or one) go, shared by the marker and its carrier
  function spikesAt(d, O) {
    const r = d.stemD / 2, safe = grow(O, -(r + .9)), loops = safe.isEmpty() ? [] : safe.toPolygons();
    const inside = ([x, y]) => { let s = false; for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > y) !== (l[j][1] > y) && x < (l[j][0] - l[i][0]) * (y - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) s = !s; return s; };
    if (d.stem === 'one') { if (inside([0, 0])) return [[0, 0]]; }
    else for (let q = Math.max(4, d.size * .24); q > r * 2 + 1.2; q *= .88) for (const t of [0, 60, 30]) { const p = polarPts(3, q).map(([x, y]) => spin(x, y, t)); if (p.every(inside)) return p; }
    if (!loops.length) return [];
    // an awkward shape: one spike in its roomiest spot, or three spread as far apart as they'll go
    let c = safe; for (let k = 0; k < 40; k++) { const n = grow(c, -.5); if (n.isEmpty()) break; c = n; } const b = c.decompose()[0].bounds(), mid = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2]; if (d.stem === 'one') return [mid];
    const pool = walk(safe, .8).map(p => [p[0], p[1]]), out = []; while (out.length < 3) { const from = out.length ? out : [mid]; let best = null, far = -1; for (const p of pool) { const q = Math.min(...from.map(o => Math.hypot(o[0] - p[0], o[1] - p[1]))); if (q > far) { far = q; best = p; } } if (out.length && far < r * 2 + 1) break; out.push(best); } return out;
  }
  // magnet carriers need a flat marker with a magnet in it; everything else snaps in
  const snaps = d => d.hold === 'snap' || d.stem !== 'none' || d.magnet === 'none';
  // Spots for spring clips: flat or gently curved bits of the edge on the left and right, clear of the loop, neck and thumb notch
  function clipSpots(slot, size, FW) {
    const w = walk(slot, .5), n = w.length, best = {}, far = Math.round(FW + 2), near = Math.round(far * .55), turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    w.forEach(([x, y, a], i) => { const bend = Math.max(...[-far, -near, near, far].map(k => turn(w[(i + k + n) % n][2], a))); if (bend > .62 || Math.abs(x) < size * .2) return; const side = (x > 0 ? 'r' : 'l') + (y > 0 ? 't' : 'b'), cost = Math.abs(Math.abs(y) - size * .25) / size + bend * .5 + (Math.abs(Math.sin(a)) > .93 ? 9 : 0); if (cost < 5 && (!best[side] || cost < best[side].cost)) best[side] = { x, y, a, cost }; });
    const out = Object.values(best).filter((p, i, all) => !all.some((q, j) => j < i && Math.hypot(p.x - q.x, p.y - q.y) < 11)); return out.some(p => p.x > 0) && out.some(p => p.x < 0) ? out : [];
  }
  // Flat spring arms for markers without spikes: a stretch of the wall, fixed at one end, that bends sideways. They need no depth, so the base can be thin.
  function armSpots(slot, size, wall, avoid, down) {      // down: every free end points to -y, which is up on the bed when the carrier prints standing
    const w = walk(slot, .5), n = w.length, at = k => w[(k % n + n) % n], turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), strip = (i, j, a, b) => { const s = Math.sign(j - i) || 1, k = []; for (let q = i; s > 0 ? q <= j : q >= j; q += s) k.push(at(q)); return cs([[...k.map(p => [p[0] + Math.cos(p[2]) * a, p[1] + Math.sin(p[2]) * a]), ...k.reverse().map(p => [p[0] + Math.cos(p[2]) * b, p[1] + Math.sin(p[2]) * b])]], 'NonZero'); };
    const ramp = (i, s) => { const a = at(i), b = at(i + s * 7), o = (p, q) => [p[0] + Math.cos(p[2]) * q, p[1] + Math.sin(p[2]) * q]; return cs([[o(a, -.3), o(a, wall + 1.1), o(b, wall + 1.1)]], 'NonZero'); };      // printed standing, the wall above an arm leans out from the base instead of starting in mid-air
    for (const len of [12, 10.5, 9, 7.5]) {
      const L = Math.round(len * 2), best = {};
      for (let i = 0; i < n; i++) for (const s of [1, -1]) {
        const a = at(i), b = at(i + s * L), m = at(i + s * L / 2 | 0); if ((down ? a[1] < b[1] + 3 : Math.abs(b[1]) < Math.abs(a[1]) + 2) || Math.abs(m[0]) < size * .2 || a[0] * b[0] < 0 || !down && a[1] * b[1] < -4) continue;
        let bend = 0, last = a; for (let k = 2; k <= L + 4; k += 2) { const q = at(i + s * k); bend = Math.max(bend, turn(q[2], last[2])); last = q; } if (bend > .22 || turn(a[2], at(i + s * (L + 2))[2]) > 1) continue;
        const side = (m[0] > 0 ? 'r' : 'l') + ((down ? m[1] : b[1]) > 0 ? 't' : 'b'), cost = Math.abs(Math.abs(m[1]) - size * (down && m[1] > 0 ? .34 : .26)) / size + bend; if (best[side] && cost >= best[side].cost) continue;
        const room = strip(i - s * 2, i + s * (L + (down ? 7 : 2)), -1, wall + 1); if (!room.intersect(avoid).isEmpty()) continue; best[side] = { i, s, L, cost, room };
      }
      const all = Object.values(best); if (all.length === 4 && all.every((p, i) => all.every((q, j) => j <= i || p.room.intersect(q.room).isEmpty()))) return all.map(p => { const e = p.i + p.s * p.L, b = at(e - p.s * 5); return { x: b[0], y: b[1], a: b[2], arm: strip(p.i, e, 0, wall), free: strip(p.i, e + p.s * 2, -.6, .02).add(strip(p.i, e + p.s * 2, wall, wall + 1.1)).add(strip(e, e + p.s * 2, -.6, wall + 1.1)).add(down ? ramp(e + p.s * 2, p.s) : none()) }; });
    } return [];
  }
  function carrier(d, O, T, C, say, full, rimTop, e, pins, shell) {
    const snap = snaps(d), slot = grow(O, .25), wall = snap ? 1.6 : 1.8, cup = grow(slot, wall), thumbs = d.holder === 'divot' ? 90 : -90, deep = Math.max(1, r1(T * .55)), mag = d.magT + .15, spiked = d.stem !== 'none', hole2 = snap ? null : circ(d.magD / 2 + d.magFit / 2), b = cup.bounds();
    // an open bite through the edge: the marker hangs over it, so a fingertip can push it up from below
    const thumb = ang => {
      const br = Math.min(9, d.size * .27), far = slot.rotate(-ang).intersect(CrossSection.square([400, d.size * .16], true)).bounds().max[0], keep2 = [...(hole2 ? [[0, 0, d.magD / 2 + d.magFit / 2 + 1.4]] : []), ...(spiked ? pins.map(p => [...p, d.stemD / 2 + 1.7]) : [])];
      let u = Math.min(6, d.size * .19), at; for (; u > 1; u -= .25) { at = spin(far - u + br, 0, ang); if (keep2.every(([x, y, q]) => Math.hypot(x - at[0], y - at[1]) > q + br)) break; }
      const path = CrossSection.hull([circ(br, ...at), circ(br + 2, ...spin(far + wall + br + 1, 0, ang))]); return path;
    };
    const bite = thumb(thumbs), arms = snap && !spiked ? armSpots(slot, d.size, wall, full ? bite.add(full.subtract(grow(slot, .3))) : bite, d.holder === 'clip') : [], slim = arms.length > 0;
    let clips = [], FW = 7; if (snap && !slim) for (FW of [7, 5, 3.6]) if ((clips = clipSpots(slot, d.size, FW)).length) break;
    const floor = !snap ? mag + 1 : slim || !clips.length && !spiked ? (d.holder === 'divot' ? 3.2 : 2) : Math.max(6, spiked ? d.stemL + 1.6 : 0), H = floor + deep, pocket = ex(slot, floor, 99), hole = hole2 && ex(hole2, floor - mag, floor + 1);
    // Spring clips: an upright finger with slits beside it and a trench behind it, so it bends along its whole height, and a ramped bump over the marker's edge
    const reach = .75, tip = floor + rimTop + .55 - (d.edgeStyle === 'chamfer' ? e : .59 * e), top = tip + reach + .1;
    if (snap && !slim && !clips.length) say('This outline has no smooth sides for the snap clips, so the marker would only rest in the carrier.', { hold: 'magnet', magnet: 'open', stem: 'none' }, 'Use a magnet instead');
    const put3 = (m, p) => m.rotate([0, 0, p.a * 180 / Math.PI]).translate([p.x, p.y, 0]), box = (x0, x1, y0, y1, z0, z1) => Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]);
    const cut = m => {
      m = m.subtract(pocket).subtract(ex(bite, -1, 99)); if (hole) return m.subtract(hole);
      if (full) m = m.subtract(ex(full, floor, 99));
      if (spiked) for (const [x, y] of pins) m = m.subtract(Manifold.cylinder(d.stemL + .6, d.stemD / 2 + .3, d.stemD / 2 + .3, 32).translate([x, y, floor - d.stemL - .6])).subtract(Manifold.cylinder(1.3, d.stemD / 2 + .3, d.stemD / 2 + 1.6, 32).translate([x, y, floor - 1.29]));
      for (const p of arms) {
        const bump = cs([[[-reach, tip], [.4, tip - reach - .4], [.4, tip + reach + .1], [0, tip + reach + .1]]], 'NonZero').extrude(4).rotate([90, 0, 0]).translate([0, 2, 0]);
        m = m.subtract(ex(p.free, -1, 99)).add(ex(p.arm, 0, top)).add(put3(bump, p));
      }
      const ring = cup.subtract(slot);
      for (const p of clips) {
        const zone = CrossSection.square([7, FW], true).rotate(p.a * 180 / Math.PI).translate([p.x, p.y]);
        const trench = put3(uni([box(-1.3, 0, -FW / 2 - .8, FW / 2 + .8, 1.6, 99), box(-1.3, 5, FW / 2, FW / 2 + .8, 1.6, 99), box(-1.3, 5, -FW / 2 - .8, -FW / 2, 1.6, 99)]), p);
        const bump = cs([[[-reach, tip], [.4, tip - reach - .4], [.4, tip + reach + .1], [0, tip + reach + .1]].map(([x, z]) => [x, z])], 'NonZero').extrude(FW - .8).rotate([90, 0, 0]).translate([0, FW / 2 - .4, 0]);
        m = m.subtract(trench.subtract(ex(zone.intersect(ring), 0, 99))).add(ex(zone.intersect(ring), 1, top)).add(put3(bump, p));
      }
      return m.subtract(shell.translate([0, 0, floor + .04]));      // nothing may press on a seated marker
    };
    let m;
    if (d.holder === 'key') {
      const y = b.max[1] + 2.2, tab = CrossSection.hull([circ(5, 0, y), circ(5, 0, y - 8)]);
      m = cut(bevel(filled(cup.add(tab)), H, .5, .5, true)).subtract(ex(circ(2.6, 0, y), -1, 99));
    } else if (d.holder === 'clip') {
      const w = Math.min(16, d.size * .5), y0 = b.min[1], y1 = b.max[1] + 1.5, gap = 1.9, t = 1.9, plate = filled(cup.add(CrossSection.square([w + 4, y1 - (y1 - 9)], true).translate([0, y1 - 4.5]))), up = gap + t;
      const top = cut(ex(plate, 0, H)).translate([0, 0, up]), tongue = CrossSection.square([w, y1 - y0 - w / 2], true).translate([0, (y1 + y0 + w / 2) / 2]).add(circ(w / 2, 0, y0 + w / 2));
      const bump = Manifold.cylinder(w * .7, .75, .75, 24, true).rotate([0, 90, 0]).translate([0, y0 + w / 2, t]);
      m = top.add(ex(tongue, 0, t)).add(bump).add(ex(CrossSection.square([w + 4, 2.4], true).translate([0, y1 - 1.2]), 0, up + .5)); m = m.subtract(ex(CrossSection.square([200, 50], true).translate([0, y1 + 25]), -1, 99));
    } else {
      const R = -b.min[1], neck = 12, y = -R - 10, tine = 40, plan = filled(cup.add(CrossSection.hull([CrossSection.square([neck + 8, 1], true).translate([0, -R + 4]), CrossSection.square([neck + 3, 1], true).translate([0, y - 9])])));
      const body = bevel(plan, H, .9, .9, true), leg = s => CrossSection.hull([CrossSection.square([4.4, 1], true).translate([s * (neck / 2 - .7), y - 8]), circ(.8, s * (neck / 2 - 1.4), y - 9 - tine)]);
      const side = cs([[[y + 2, 0], [y + 2, H], [y - 9, H], [y - 9 - tine - 2, 1.6], [y - 9 - tine - 2, 0]].map(([a, z]) => [a, z]).reverse()], 'NonZero').extrude(60).rotate([90, 0, 90]).translate([-30, 0, 0]);
      const tines = ex(filled(leg(1)).add(leg(-1)), 0, H).intersect(side);
      m = cut(body).add(tines.subtract(pocket));
    }
    return [{ id: 'holder', name: 'Carrier', color: C.holder, seat: floor + (d.holder === 'clip' ? 3.8 : 0), ...mesh(m) }];
  }

  /* ---------- ball stencil: a shell over part of a golf ball, with the markings cut through it ---------- */
  const BALL = 21.335;
  // Bend a flat drawing (mm, measured along the ball) onto the sphere. Lines along x stay parallel; "tall" does the same for lines along y.
  const onBall = (c, r0, r1, tall) => ex(c, 0, 1).refineToLength(.8).warp(v => {
    const r = r0 + v[2] * (r1 - r0), a = v[0] / BALL, b = v[1] / BALL, q = tall ? [Math.sin(a), Math.sin(b) * Math.cos(a), Math.cos(b) * Math.cos(a)] : [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]; v[0] = q[0] * r; v[1] = q[1] * r; v[2] = q[2] * r;
  });
  // The middles of letters like A and O would drop out, so join each one to the outside with a small upright link
  function linked(c, w) {
    const out = c.decompose().map(part => {
      const loops = part.toPolygons(), holes = loops.filter(l => area2(l) < -.35), whole = cs(loops.filter(l => area2(l) > 0 || area2(l) < -.35), 'NonZero'); if (!holes.length) return whole;
      const b = whole.bounds(), at = []; for (const h of holes) { const xs = h.map(q => q[0]), x = (Math.min(...xs) + Math.max(...xs)) / 2; if (!at.some(a => Math.abs(a - x) < w)) at.push(x); }
      return whole.subtract(CrossSection.union(at.map(x => CrossSection.square([w, b.max[1] - b.min[1] + 2], true).translate([x, (b.min[1] + b.max[1]) / 2]))));
    }); return out.length ? CrossSection.union(out) : c;
  }
  // art: { text, pic } as flat shapes from the page
  function stencil(s, art) {
    const issues = [], say = (text, fix, label, soft) => issues.push({ text, fix, label, soft }), Ri = BALL + s.fit, Ro = Ri + s.thick, zp = BALL - 2 * BALL * s.cover / 100, reach = BALL * Math.acos(Math.max(-1, Math.min(1, zp / BALL))), sq2 = (w, h, x = 0, y = 0) => CrossSection.square([w, h], true).translate([x, y]);
    const rimR = Math.sqrt(Ro * Ro - (zp > 0 ? zp * zp : 0)) + 1;
    // Printed like a bowl, so the outside follows the ball down to 45°, then runs straight to a flat base: nothing hangs, so no supports.
    const flatZ = Ri + Math.min(1, s.thick), t45 = Ro * Math.SQRT1_2, shoulder = Manifold.cylinder(flatZ - t45, t45, t45 - (flatZ - t45), 144).translate([0, 0, t45]);
    let shell = Manifold.sphere(Ro, 144).add(shoulder).add(Manifold.cylinder(1.6, rimR, rimR, 144).translate([0, 0, zp])).add(Manifold.cylinder(3, rimR, rimR - 3, 144).translate([0, 0, zp + 1.6])).subtract(Manifold.sphere(Ri, 160)).trimByPlane([0, 0, 1], zp).trimByPlane([0, 0, -1], -flatZ);
    const flat = [], zones = [];
    const place2 = (a, k, x, y, rot) => { let c = cs(a.outline); if (a.unit !== 'mm') { const q = k / Math.max(a.w, a.h); c = c.translate([-a.w / 2, -a.h / 2]).scale([q, q]); } return (rot ? c.rotate(rot) : c).translate([x, y]).simplify(.01); };
    const add = (a, k, x, y, rot, name) => { if (!a || a.kind !== 'flat') return; const raw = place2(a, k, x, y, rot), b = raw.bounds(), far = Math.max(...raw.toPolygons().flat().map(v => Math.hypot(v[0], v[1]))); if (far > reach - 3.2) say(`${name} runs too close to the edge of the stencil. Make it smaller or move it in.`, null); const c = linked(raw, 1).intersect(circ(reach - 2.6)); flat.push([c, false]); zones.push(sq2(b.max[0] - b.min[0] + 3.2, b.max[1] - b.min[1] + 3.2, (b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2)); };
    add(art.text, 0, s.textX, s.textY, s.textRot, 'Your text'); add(art.pic, s.picSize, s.picX, s.picY, 0, 'Your picture');
    if (s.line !== 'none') {
      const H = (reach - 3.6) * s.lineL / 100, w = s.lineW, g = s.gap, keepOff = c => { for (const z of zones) c = c.subtract(z); return c; }, link = c => s.links && H > 14 ? c.subtract(sq2(1.2, 60, H * .52)).subtract(sq2(1.2, 60, -H * .52)) : c;
      const rows = { line: [[0, w]], triple: [[0, w], [g, w * .7], [-g, w * .7]], rails: [[g, w], [-g, w]], cross: [[0, w]], arrow: [[0, w]], dots: [] }[s.line] || [];
      let c = rows.length ? CrossSection.union(rows.map(([y, h]) => sq2(2 * H, h, 0, y))) : none();
      if (s.line === 'arrow') { const a = Math.max(3.4, w * 3); c = sq2(2 * H - a, w, -a / 2).add(cs([[[H, 0], [H - a, a * .6], [H - a, -a * .6]]], 'NonZero')); }
      if (s.line === 'dots') { const a = []; for (let x = 0; x <= H; x += w * 2.6) { a.push(circ(w * .8, x)); if (x) a.push(circ(w * .8, -x)); } c = CrossSection.union(a); }
      c = keepOff(s.line === 'dots' ? c : link(c)); flat.push([c, false]);
      if (s.line === 'cross') { let v = sq2(w, 2 * H).subtract(sq2(w * 3 + 2.4, w + 2.4)); if (s.links && H > 14) v = v.subtract(sq2(9, 1.2, 0, H * .52)).subtract(sq2(9, 1.2, 0, -H * .52)); flat.push([keepOff(v), true]); }
    }
    const cuts = flat.filter(([c]) => !c.isEmpty()); let ink = null;
    if (cuts.length) { shell = shell.subtract(uni(cuts.map(([c, tall]) => onBall(c, Ri - 2, Ro + 3, tall)))); ink = uni(cuts.map(([c, tall]) => onBall(c, BALL - .5, BALL + .05, tall))); } else say('Add some text, a picture or a line to cut into the stencil.', null, null, true);
    if (s.notch) for (let k = 0; k < 4; k++) shell = shell.subtract(Manifold.cylinder(12, .9, .9, 4).rotate([0, 90, 0]).translate([Ri - 3, 0, zp]).rotate([0, 0, k * 90]));
    const bits = shell.decompose().sort((a, b) => b.volume() - a.volume()); if (bits.slice(1).some(b => b.volume() > .4)) say('Part of the stencil is cut off from the rest and would fall out. Turn on the links, shorten the lines or spread things apart.', s.links ? { st: { lineL: Math.max(30, s.lineL - 15) } } : { st: { links: true } }, s.links ? 'Shorten the lines' : 'Turn on links');
    // Look for bits that would start printing in mid-air: go up through the print and check that each piece of a layer touches the one below
    let air = false; for (let z = flatZ - .15, prev = null; z > zp + 1 && !air; z -= .3) { const now = shell.slice(z); if (prev) air = now.decompose().some(c => c.area() > .15 && c.intersect(prev).area() < .01); prev = now; }
    if (air && !issues.length) say('A small part of this one starts printing in mid-air. Move things closer to the middle, or turn on supports for the stencil.', null, null, true);
    shell = bits[0]; const b = shell.boundingBox(), parts = [{ id: 'stencil', name: 'Ball stencil', color: s.colour, ...mesh(shell) }]; if (ink) parts.push({ id: 'ink', name: 'Ink', color: s.ink, ...mesh(ink) });
    const res = { onBall: true, parts, holder: [], dims: [0, 1, 2].map(a => r1(b.max[a] - b.min[a])), issues, magnet: null, pause: 0, T: 3, top: 3, base: { lo: [-24, -24, -BALL], hi: [24, 24, BALL] }, volume: parts[0].volume, hvol: 0 }; sweep([]); return res;
  }
  // outline picture for the shape buttons
  const icon = d => { const c = outlineOf(d, {}), p = c.toPolygons(); sweep([]); return p; };
  // every colour joined into one watertight solid, for a plain STL
  const fuse = parts => { const m = uni(parts.map(p => { const g = new Mesh({ numProp: 3, vertProperties: p.pos.slice(), triVerts: p.idx.slice() }); g.merge(); return keep(new Manifold(g)); }));
    const bits = m.decompose(), real = bits.filter(b => Math.abs(b.volume()) > .005), join = list => { const k = list.map(mesh), pos = new Float32Array(k.reduce((n, q) => n + q.pos.length, 0)), idx = new Uint32Array(k.reduce((n, q) => n + q.idx.length, 0)); let p = 0, i = 0; for (const q of k) { pos.set(q.pos, p); idx.set(q.idx.map(v => v + p / 3), i); p += q.pos.length; i += q.idx.length; } return { pos, idx, volume: m.volume() }; }, r = real.length && real.length < bits.length ? join(real) : mesh(m); sweep([]); return r;      // drop paper-thin leftovers where colours met on a curve
  };
  return { build, stencil, icon, fuse, M, fromMesh(pos) { const r = meshToSolid(pos); sweep([r.solid]); return { kind: 'solid', ...r }; }, drop(a) { try { a?.solid?.delete(); } catch { } } };
}

/* ---------- files ---------- */

export function stl(list) {    // [{pos,idx}]
  const n = list.reduce((a, m) => a + m.idx.length / 3, 0), b = new ArrayBuffer(84 + n * 50), v = new DataView(b); v.setUint32(80, n, true);
  let o = 84;
  for (const { pos, idx } of list) for (let t = 0; t < idx.length; t += 3) {
    const P = [0, 1, 2].map(k => { const i = idx[t + k] * 3; return [pos[i], pos[i + 1], pos[i + 2]]; });
    const u = P[1].map((x, i) => x - P[0][i]), w = P[2].map((x, i) => x - P[0][i]);
    const N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...N) || 1;
    for (const q of [N.map(x => x / l), ...P]) for (const x of q) { v.setFloat32(o, x, true); o += 4; }
    o += 2;
  }
  return new Uint8Array(b);
}

export function zip(files) {   // [{name,data:Uint8Array}] stored, no compression
  const tab = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = d => { let c = -1; for (let i = 0; i < d.length; i++) c = tab[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const enc = new TextEncoder(), out = [], dir = []; let off = 0;
  for (const { name, data } of files) {
    const nm = enc.encode(name), h = new DataView(new ArrayBuffer(30)), c = crc(data);
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 0x21, true); h.setUint32(14, c, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true);
    const d = new DataView(new ArrayBuffer(46));
    d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(8, 0x800, true); d.setUint16(14, 0x21, true); d.setUint32(16, c, true); d.setUint32(20, data.length, true); d.setUint32(24, data.length, true); d.setUint16(28, nm.length, true); d.setUint32(42, off, true);
    out.push(new Uint8Array(h.buffer), nm, data); dir.push(new Uint8Array(d.buffer), nm); off += 30 + nm.length + data.length;
  }
  const ds = dir.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, ds, true); e.setUint32(16, off, true);
  const all = [...out, ...dir, new Uint8Array(e.buffer)], r = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let o = 0;
  for (const x of all) { r.set(x, o); o += x.length; }
  return r;
}

export function threeMF(items) {  // [{name, parts:[{name,color,pos,idx}]}], each item one printed piece
  const colors = [...new Set(items.flatMap(i => i.parts.map(p => p.color.toUpperCase())))], enc = new TextEncoder();
  let id = 2, x = 0, y = 0, tall = 0; const objs = [], build = [], n = v => +v.toFixed(4);
  for (const it of items) {
    const ids = []; let lo = [1e9, 1e9], hi = [-1e9, -1e9], zmin = 1e9;
    for (const p of it.parts) {
      const V = [], T = [];
      for (let i = 0; i < p.pos.length; i += 3) { V.push(`<vertex x="${n(p.pos[i])}" y="${n(p.pos[i + 1])}" z="${n(p.pos[i + 2])}"/>`); zmin = Math.min(zmin, p.pos[i + 2]); for (let a = 0; a < 2; a++) { lo[a] = Math.min(lo[a], p.pos[i + a]); hi[a] = Math.max(hi[a], p.pos[i + a]); } }
      for (let i = 0; i < p.idx.length; i += 3) T.push(`<triangle v1="${p.idx[i]}" v2="${p.idx[i + 1]}" v3="${p.idx[i + 2]}"/>`);
      objs.push(`<object id="${id}" type="model" name="${p.name}" pid="1" pindex="${colors.indexOf(p.color.toUpperCase())}"><mesh><vertices>${V.join('')}</vertices><triangles>${T.join('')}</triangles></mesh></object>`); ids.push(id++);
    }
    objs.push(`<object id="${id}" type="model" name="${it.name}"><components>${ids.map(i => `<component objectid="${i}"/>`).join('')}</components></object>`);
    if (x && x + hi[0] - lo[0] > 235) { x = 0; y += tall + 6; tall = 0; }      // next row: the A1 bed is 256 mm wide
    build.push(`<item objectid="${id++}" transform="1 0 0 0 1 0 0 0 1 ${n(x - lo[0] + 8)} ${n(y - lo[1] + 8)} ${n(-zmin)}"/>`); x += hi[0] - lo[0] + 6; tall = Math.max(tall, hi[1] - lo[1]);
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><basematerials id="1">${colors.map((c, i) => `<base name="Colour ${i + 1}" displaycolor="${c}"/>`).join('')}</basematerials>${objs.join('')}</resources><build>${build.join('')}</build></model>`;
  return zip([
    { name: '[Content_Types].xml', data: enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>') },
    { name: '_rels/.rels', data: enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>') },
    { name: '3D/3dmodel.model', data: enc.encode(xml) }]);
}
