// Outline shapes, as point lists around 0,0. Each is scaled to the marker's size afterwards, so only proportions matter here.
const T = Math.PI * 2, polar = (n, r, turn = Math.PI / 2) => Array.from({ length: n }, (_, i) => { const a = turn + i * T / n, q = typeof r === 'function' ? r(a, i) : r; return [Math.cos(a) * q, Math.sin(a) * q]; });
const arc = (cx, cy, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
export const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// id, label, options shown for it, builder -> list of loops to merge (non-zero)
export const SHAPES = [
  ['circle', 'Coin', [], () => [polar(180, 50)]],
  ['oval', 'Oval', ['aspect'], d => [polar(180, 50).map(([x, y]) => [x, y * d.aspect])]],
  ['scallop', 'Scallop', ['points', 'bite'], d => [polar(d.points * 24, a => 50 - d.bite * 14 * (1 - Math.abs(Math.cos((a - Math.PI / 2) * d.points / 2))))]],
  ['gear', 'Bottle cap', ['points', 'bite'], d => [polar(Math.max(192, d.points * 24), a => 50 - d.bite * 7 * (1 - Math.cos((a - Math.PI / 2) * d.points)) / 2)]],
  ['poly', 'Polygon', ['sides'], d => [polar(d.sides, 50, Math.PI / 2 + (d.sides % 2 ? 0 : Math.PI / d.sides))]],
  ['square', 'Tile', ['aspect'], d => [[[-50, -50 * d.aspect], [50, -50 * d.aspect], [50, 50 * d.aspect], [-50, 50 * d.aspect]]]],
  ['squircle', 'Squircle', [], () => [polar(180, a => 50 / (Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4) ** .25)]],
  ['diamond', 'Diamond', ['aspect'], d => [[[0, 50], [-50 * d.aspect, 0], [0, -50], [50 * d.aspect, 0]]]],
  ['shield', 'Shield', [], () => [[[-42, 46], ...arc(8, 8, 50, 180, 247, 20), [0, -52], ...arc(-8, 8, 50, 293, 360, 20), [42, 46]]]],
  ['crest', 'Crest', [], () => [[[0, 50], ...arc(-24, 62, 22, -35, -100, 12).map(([x, y]) => [x, y]), [-44, 40], ...arc(6, 4, 48, 170, 240, 20), [0, -54], ...arc(-6, 4, 48, 300, 370, 20), [44, 40], ...arc(24, 62, 22, -80, -145, 12)]]],
  ['heart', 'Heart', [], () => [Array.from({ length: 160 }, (_, i) => { const t = i * T / 160; return [-16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]; })]],
  ['star', 'Star', ['points', 'bite'], d => [polar(d.points * 2, (a, i) => i % 2 ? 50 * (1 - d.bite * .75) : 50)]],
  ['seal', 'Seal', ['points', 'bite'], d => [polar(d.points * 4, (a, i) => i % 2 ? 50 * (1 - d.bite * .22) : 50)]],
  ['clover', 'Clover', ['leaves'], d => { const n = d.leaves, out = []; for (let k = 0; k < n; k++) { const a = Math.PI / 2 + (n % 2 ? 0 : Math.PI / n) + k * T / n, c = Math.cos(a), s = Math.sin(a); out.push(Array.from({ length: 80 }, (_, i) => { const t = i * T / 80, x = -16 * Math.sin(t) ** 3 * 1.45, y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 17) * 1.75; return [x * s + y * c, -x * c + y * s]; })); } out.push(polar(60, 23)); const st = [[-3, -4], [-1, -34], [4, -52], [12, -50], [7, -34], [5, -4]]; out.push(st.map(p => p)); return out; }],
  ['flower', 'Flower', ['points', 'bite'], d => [polar(d.points * 30, a => 50 * (1 - d.bite * .35 * (1 - Math.cos((a - Math.PI / 2) * d.points)) / 2))]],
  ['pin', 'Map pin', [], () => [[...arc(0, 14, 36, -28, 208, 60), [0, -52]]]],
  ['pennant', 'Pin flag', [], () => [[[-34, -52], [-24, -52], [-24, -2], [46, 24], [-24, 50], [-34, 50]], polar(60, 1).map(([x, y]) => [x * 24 - 26, y * 7 - 50])]],
  ['tee', 'Ball on tee', [], () => [polar(120, 27).map(([x, y]) => [x, y + 24]), [[-17, 4], [-13, -3], [-5, -10], [-3.2, -48], [0, -54], [3.2, -48], [5, -10], [13, -3], [17, 4]]]],
  ['tag', 'Dog tag', ['aspect'], d => { const h = Math.min(.95, d.aspect) * 50, w = 50 - h; return [[...arc(w, 0, h, -90, 90, 40), ...arc(-w, 0, h, 90, 270, 40)]]; }],
  ['green', 'Putting green', ['seed'], d => { const r = rng(d.seed * 7919), k = [1, 2, 3, 4].map(f => [f, r() * T, (r() * .5 + .5) * [.07, .17, .09, .045][f - 1]]); return [polar(200, a => 50 * (1 + k.reduce((s, [f, p, m]) => s + Math.sin(a * f + p) * m, 0)))]; }]
];

const noise = seed => { const r = rng(seed), P = Array.from({ length: 256 }, () => r()), v = (x, y) => P[(P[(x & 255)] * 255 + y * 57 | 0) & 255]; return (x, y) => { const X = Math.floor(x), Y = Math.floor(y), f = t => t * t * t * (t * (t * 6 - 15) + 10), u = f(x - X), w = f(y - Y), l = (a, b, t) => a + (b - a) * t; return l(l(v(X, Y), v(X + 1, Y), u), l(v(X, Y + 1), v(X + 1, Y + 1), u), w); }; };

// Patterns fill a square of half-width R (mm). s: scale in mm, w: line weight 0..1. Returns loops, or {field} to be traced, or {dimples}
const bar = (x0, y0, x1, y1, w) => { const a = Math.atan2(y1 - y0, x1 - x0), s = Math.sin(a) * w / 2, c = Math.cos(a) * w / 2; return [[x0 + s, y0 - c], [x1 + s, y1 - c], [x1 - s, y1 + c], [x0 - s, y0 + c]]; };
const hexes = (R, s, fn) => { const out = [], h = s * Math.sqrt(3) / 2; for (let j = -Math.ceil(R / h); j <= Math.ceil(R / h); j++) for (let i = -Math.ceil(R / s) - 1; i <= Math.ceil(R / s) + 1; i++) out.push(fn(i * s + (j & 1 ? s / 2 : 0), j * h)); return out; };
const lines = (R, s) => { const k = Math.ceil(R / s); return Array.from({ length: 2 * k + 1 }, (_, i) => (i - k) * s); };
export const PATTERNS = [
  ['none', 'Smooth'],
  ['dimples', 'Dimples', (R, s) => ({ dimples: hexes(R, s, (x, y) => [x, y]) })],
  ['stripes', 'Mown stripes', (R, s, w) => lines(R, s).map(x => bar(x, -R, x, R, s * w))],
  ['checker', 'Checkers', (R, s) => { const out = [], L = lines(R, s); L.forEach((x, i) => L.forEach((y, j) => (i + j) % 2 || out.push([[x + .02, y + .02], [x + s - .02, y + .02], [x + s - .02, y + s - .02], [x + .02, y + s - .02]]))); return out; }],
  ['argyle', 'Argyle', (R, s, w) => { const out = [], q = s * 1.1, a = q * .62, t = Math.max(.35, w * .9); lines(R + q, q * 1.3).forEach((x, i) => lines(R + q, q * 2).forEach(y => { const Y = y + (i & 1 ? q : 0); out.push([[x + a, Y], [x, Y + a * 1.5], [x - a, Y], [x, Y - a * 1.5]]); })); const g = q * 2, m = 1.3 / 1; for (const k of lines(R * 3, g)) { out.push(bar(-R * 1.5, k - R * 1.5 / m + q, R * 1.5, k + R * 1.5 / m + q, t), bar(-R * 1.5, k + R * 1.5 / m + q, R * 1.5, k - R * 1.5 / m + q, t)); } return out; }],
  ['topo', 'Green contours', (R, s, w, seed) => { const f = noise(seed), g = noise(seed + 9); return { field: (x, y) => { const v = f(x / s / 2.6 + 40, y / s / 2.6 + 40) * .75 + g(x / s / 1.3 + 9, y / s / 1.3 + 9) * .25, t = v * 9; return 1 - Math.abs((t % 1) - .5) * 2 - (1 - w * .75) + .5; } }; }],
  ['camo', 'Camo', (R, s, w, seed) => { const f = noise(seed), g = noise(seed + 5); return { field: (x, y) => f(x / s + 40, y / s + 40) * .7 + g(x / s * 2.2, y / s * 2.2 + 30) * .3 + (w - .5) * .6 }; }],
  ['honey', 'Honeycomb', (R, s, w) => hexes(R, s, (x, y) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 6 + i * Math.PI / 3, r = s / Math.sqrt(3) * (1 - w * .5); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }))],
  ['dots', 'Dots', (R, s, w) => hexes(R, s, (x, y) => polar(28, s * w * .5).map(([a, b]) => [a + x, b + y]))],
  ['waves', 'Waves', (R, s, w) => lines(R + s, s).map(y => { const up = [], dn = []; for (let x = -R; x <= R; x += .4) { const v = y + Math.sin(x / s * 2.2) * s * .32; up.push([x, v - s * w / 2]); dn.unshift([x, v + s * w / 2]); } return [...up, ...dn]; })],
  ['rays', 'Sunburst', (R, s, w) => { const n = Math.max(6, Math.round(60 / s)); return Array.from({ length: n }, (_, i) => { const a = i * T / n, h = T / n * w / 2; return [[Math.cos(a) * .8, Math.sin(a) * .8], [Math.cos(a - h) * R * 1.5, Math.sin(a - h) * R * 1.5], [Math.cos(a + h) * R * 1.5, Math.sin(a + h) * R * 1.5]]; }); }],
  ['rings', 'Rings', (R, s, w) => { const out = []; for (let r = s / 2; r < R * 1.45; r += s) { out.push(polar(120, r + s * w / 2)); if (r - s * w / 2 > .1) out.push(polar(120, r - s * w / 2).reverse()); } return out; }],
  ['grass', 'Turf', (R, s, w, seed) => { const r = rng(seed); return hexes(R, s * .62, (x, y) => { x += (r() - .5) * s * .4; y += (r() - .5) * s * .4; const h = s * (.45 + r() * .3), b = Math.max(.35, s * w * .28), k = (r() - .5) * h; return [[x - b / 2, y - h / 2], [x + b / 2, y - h / 2], [x + k * .4 + b / 3, y], [x + k, y + h / 2], [x + k * .4 - b / 3, y]]; }); }]
];
