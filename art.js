// Turns pictures, words, icons and model files into shapes the core can use.
import { FONTS } from './fonts.js';
import { drawIcon } from './icons.js';
import { contours, traceImage } from './core.js';
export { FONTS };
for (const [id, , w, b] of FONTS) document.fonts.add(new FontFace('MM ' + id, `url(data:font/woff2;base64,${b})`, { weight: '' + w }));
export const fontsReady = Promise.all([...document.fonts].filter(f => /^"?MM /.test(f.family)).map(f => f.load())).catch(() => { });
export async function addFont(id, data) { const f = new FontFace('MM ' + id, data.slice(0)); await f.load(); document.fonts.add(f); }
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const area = l => { let a = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) a += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return Math.abs(a / 2); };
const box = ls => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const l of ls) for (const [x, y] of l) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; };
const alphaLoops = (x, w, h, min) => { const d = x.getImageData(0, 0, w, h).data, f = new Float32Array(w * h); for (let i = 0; i < f.length; i++) f[i] = d[i * 4 + 3] / 255; return contours(f, w, h).filter(l => area(l) > min); };

export function iconArt(id) { const S = 520, [, x] = canvas(S, S); drawIcon(x, id, S); const ls = alphaLoops(x, S, S, 30), [a, b, c, d] = box(ls), polys = ls.map(l => l.map(([u, v]) => [u - a, d - v])); return { kind: 'flat', w: c - a, h: d - b, outline: polys, regions: [{ color: null, polys }] }; }

// Lettering is drawn at its printed size, so "size" is the height of a capital in millimetres.
export function textArt(l, face) {
  const t = (l.text || '').replace(/\s+$/g, ''), F = FONTS.find(f => f[0] === l.font), fam = `"MM ${l.font}", "MM anton", system-ui, sans-serif`, wt = F ? F[2] : 400; if (!t.trim()) return { kind: 'none' };
  let [, x] = canvas(8, 8); x.font = `${wt} 100px ${fam}`; const cap = x.measureText('H').actualBoundingBoxAscent || 70, S = Math.min(26, 900 / Math.max(20, face * 2)), px = (l.size * S) * 100 / cap, font = `${wt} ${px}px ${fam}`, gap = (l.spacing || 0) * S; x.font = font;
  let w, h, draw;
  if (l.bend === 'none') {
    const lines = t.split('\n').map(s => s.trim()), W = s => { let q = 0; for (const ch of s) q += x.measureText(ch).width + gap; return gap ? q - gap : x.measureText(s).width; }, step = l.size * S * 1.32;
    w = Math.max(...lines.map(W)) + px; h = step * lines.length + px * 1.2; const wide = w, high = h;
    if (w > 2600) { const k = 2600 / w; return textArt({ ...l, size: l.size * k, scale: (l.scale || 1) / k }, face); }
    draw = c => { c.textAlign = 'left'; lines.forEach((s, i) => { const y = high / 2 + l.size * S / 2 + (i - (lines.length - 1) / 2) * step; let at = (wide - W(s)) / 2; if (!gap) c.fillText(s, at, y); else for (const ch of s) { c.fillText(ch, at, y); at += c.measureText(ch).width + gap; } }); };
  } else {
    const s = t.replace(/\s*\n\s*/g, ' '), bottom = l.bend === 'bottom', r = Math.max(3, (l.radius || face - (bottom ? .4 : l.size + .4))) * S, base = r, turnR = bottom ? r - l.size * S * .8 : r, chars = [...s], ws = chars.map(ch => x.measureText(ch).width + gap), sum = ws.reduce((a, b) => a + b, 0) - gap; let total = sum / turnR, k = Math.min(1, 5.6 / total);
    w = h = 2 * (r + px * 1.3); draw = c => { c.translate(w / 2, h / 2); c.textAlign = 'center'; let a = -total * k / 2; chars.forEach((ch, i) => { const m = (ws[i] - gap) / turnR * k / 2; a += m; c.save(); c.rotate(bottom ? -a : a); c.translate(0, bottom ? base : -base); c.scale(k, 1); c.fillText(ch, 0, 0); c.restore(); a += m + gap / turnR * k; }); };
  }
  w = Math.ceil(w); h = Math.ceil(h); [, x] = canvas(w, h); x.font = font; draw(x); const q = S / (l.scale || 1), ls = alphaLoops(x, w, h, 4); if (!ls.length) return { kind: 'none' }; const polys = ls.map(p => p.map(([u, v]) => [(u - w / 2) / q, (h / 2 - v) / q])), [a, b, c, d] = box(polys); let k = 1;
  if (l.bend === 'none') { const mx = (a + c) / 2, my = (b + d) / 2; for (const p of polys) for (const v of p) { v[0] -= mx; v[1] -= my; } if (l.fit) k = Math.min(1.6, (face - .5) / (Math.hypot(c - a, d - b) / 2)); }
  return { kind: 'flat', unit: 'mm', k, tall: l.size * k, w: c - a, h: d - b, outline: polys, regions: [{ color: null, polys }] };
}

export async function decode(blob, name) {
  const url = URL.createObjectURL(blob);
  try { const i = new Image(); i.src = url; await i.decode(); const W = i.naturalWidth || 512, H = i.naturalHeight || 512, s = 760 / Math.max(W, H), w = Math.max(8, Math.round(W * s)), h = Math.max(8, Math.round(H * s)); const [, x] = canvas(w, h); x.imageSmoothingQuality = 'high'; if (s < .5) { const [c2, x2] = canvas(w * 2, h * 2); x2.imageSmoothingQuality = 'high'; x2.drawImage(i, 0, 0, w * 2, h * 2); x.drawImage(c2, 0, 0, w, h); } else x.drawImage(i, 0, 0, w, h); const g = x.getImageData(0, 0, w, h); return { data: g.data, width: w, height: h, up: /svg/.test(blob.type) ? 1 : Math.max(1, s) }; }
  catch { throw Error(/\.hei[cf]$/i.test(name) ? 'This browser can’t open HEIC photos. Save it as JPG or PNG first.' : 'That picture couldn’t be opened. PNG, JPG, WebP and SVG work best.'); } finally { URL.revokeObjectURL(url); }
}
export function imageArt(l, img) {
  const photo = l.mode === 'photo', t = traceImage(img, { bg: l.bg === false ? 'keep' : 'auto', tol: l.tol, colors: photo ? 1 : l.mode === 'engrave' || l.mode === 'cut' ? Math.max(1, l.ncol) : l.ncol, smooth: l.smooth, shape: l.crop === 'none' ? 'follow' : l.crop });
  let { outline, regions } = t, w = img.width, h = img.height, gray, gw, gh;
  if (photo) { gw = w; gh = h; gray = new Float32Array(w * h); const s = []; for (let i = 0; i < gray.length; i++) { const a = img.data[i * 4 + 3] / 255; gray[i] = (img.data[i * 4] * .3 + img.data[i * 4 + 1] * .59 + img.data[i * 4 + 2] * .11) / 255 * a; if (i % 37 === 0) s.push(gray[i]); } s.sort((a, b) => a - b); const lo = s[s.length * .01 | 0], hi = s[s.length * .99 | 0] || 1, k = 1 / Math.max(.05, hi - lo); for (let p = 0; p < 2; p++) { const c = gray.slice(); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; gray[i] = (c[i] * 4 + c[i - 1] + c[i + 1] + c[i - w] + c[i + w]) / 8; } } for (let i = 0; i < gray.length; i++) gray[i] = Math.max(0, Math.min(1, (gray[i] - lo) * k)); return { kind: 'flat', w, h, outline, regions, gray, gw, gh, note: t.note }; }
  if ((l.mode === 'engrave' || l.mode === 'cut') && regions.length > 1) { const skip = l.invert ? regions.length - 1 : 0; outline = regions.filter((_, i) => i !== skip).flatMap(r => r.polys); }      // the lightest colour stays as it is; the darker ones are cut in
  const [a, b, c, d] = box(regions.length ? regions.flatMap(r => r.polys) : outline), mv = ps => ps.map(p => p.map(([x, y]) => [x - a, y - b])); return { kind: 'flat', w: c - a, h: d - b, outline: mv(outline), regions: regions.map(r => ({ color: r.color, polys: mv(r.polys) })), note: t.note };
}
const MODELS = { stl: [() => import('three/addons/loaders/STLLoader.js'), 0], ply: [() => import('three/addons/loaders/PLYLoader.js'), 0], obj: [() => import('three/addons/loaders/OBJLoader.js'), 1], '3mf': [() => import('three/addons/loaders/3MFLoader.js'), 0], glb: [() => import('three/addons/loaders/GLTFLoader.js'), 1] };
export const isModel = ext => ext in MODELS;
export async function readModel(buf, ext) {
  const THREE = await import('three'), [get, yUp] = MODELS[ext], mod = await get(), L = new (mod[Object.keys(mod).find(k => /Loader$/.test(k))])();
  const r = ext === 'glb' ? (await new Promise((a, b) => L.parse(buf, '', a, b))).scene : ext === 'obj' ? L.parse(new TextDecoder().decode(buf)) : L.parse(buf), out = [], v = new THREE.Vector3();
  const add = (g, m) => { g = g.index ? g.toNonIndexed() : g; const a = g.attributes.position; if (!a) return; const flip = m && m.determinant() < 0; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, flip ? i - i % 3 + 2 - i % 3 : i); if (m) v.applyMatrix4(m); out.push(v.x, yUp ? -v.z : v.y, yUp ? v.y : v.z); } };
  if (r.isBufferGeometry) add(r); else { r.updateMatrixWorld(true); r.traverse(o => o.isMesh && add(o.geometry, o.matrixWorld)); }
  if (!out.length) throw Error('There’s no surface to use in that file.'); if (out.length > 9 * 8e5) throw Error('That model has over 800,000 triangles. Simplify it first, then try again.'); return new Float32Array(out);
}
