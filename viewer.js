import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './shapes.js';
const SCENES = {
  studio: { sun: ['#fff6e2', 2.6], sky: ['#ffffff', '#3c7a5c', .55], env: .75 },
  day: { bg: 'linear-gradient(#5fb2e6 0,#cfeaf5 38%,#9fc9a8 46%,#2c8a4d 60%)', fog: '#a9d0b4', sun: ['#fff1d2', 3.4], sky: ['#cfeaff', '#2f7d45', 1], env: .55, at: [-120, -90, 190] },
  sunset: { bg: 'linear-gradient(#3b3a78 0,#d9677a 26%,#ffb36b 42%,#6d6a45 48%,#27562f 62%)', fog: '#b9805f', sun: ['#ffa257', 4], sky: ['#ffb6a0', '#234d2c', .7], env: .35, at: [-210, 120, 80] },
  night: { bg: 'linear-gradient(#050b1c 0,#102646 40%,#0b2419 48%,#06180f 62%)', fog: '#0b2030', sun: ['#b4c8ff', 2], sky: ['#30487c', '#0a2415', 1.1], env: .16, at: [130, 100, 190] }
};
export function makeViewer(canvas, stage, on) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 1, 9000), group = new THREE.Group(), world = new THREE.Group(); scene.add(group, world);
  // soft light panels to reflect in glossy and metal finishes
  { const e = new THREE.Scene(), box = (c, i, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); }; e.background = new THREE.Color('#5d7a6b'); box('#ffffff', 9, -4, 5, 6, 5, 3); box('#fff2d8', 6, 6, 2, 4, 2, 6); box('#ffffff', 3, 0, -6, 3, 8, 1.5); box('#0a2f23', 1, 0, 0, -8, 14, 14); const g = new THREE.PMREMGenerator(R); scene.environment = g.fromScene(e, .03).texture; }
  const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#fff', '#264', .6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .12; sun.shadow.bias = -.0004; sun.shadow.radius = 5; scene.add(sun, sun.target, hemi);
  let mode = 'studio', parts = [], res = null, dist = 1, zoom = 1, spinning = false, ex = 0, exTo = 0, showBall = false, showHolder = true, dirty = true, moving = null, velo = null, goal = null, az = -1.15, el = .62, finish = 'matte';
  const front = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.62, .34, .1)), still = matchMedia('(prefers-reduced-motion:reduce)').matches; group.quaternion.copy(front);

  function material(color) {
    const c = new THREE.Color(color), lum = .2126 * c.r + .7152 * c.g + .0722 * c.b, o = { matte: { roughness: .72 }, silk: { roughness: .34, metalness: .3, clearcoat: .4, clearcoatRoughness: .3 }, gloss: { roughness: .16, clearcoat: 1, clearcoatRoughness: .06 }, metal: { roughness: .27, metalness: .96 }, glow: { roughness: .6 } }[finish] || {};
    const m = new THREE.MeshPhysicalMaterial({ color: c, side: THREE.DoubleSide, ...o }); if (finish === 'glow' && lum > .3) { m.emissive = c.clone(); m.emissiveIntensity = mode === 'night' ? .62 : .1; } return m;
  }
  // a real ball next to the marker shows the size at a glance: 42.67 mm
  let ball; function golfBall() {
    if (ball) return ball; const g = new THREE.SphereGeometry(21.335, 200, 130), P = g.attributes.position, n = 336, D = Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; }), w = .083, v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); let best = -1; const c = Math.round((1 - v.y) * n / 2), span = 42; for (let k = Math.max(0, c - span); k < Math.min(n, c + span); k++) { const q = D[k][0] * v.x + D[k][1] * v.y + D[k][2] * v.z; if (q > best) best = q; } const a = Math.acos(Math.min(1, best)); const dip = a < w ? .34 * (1 - (a / w) ** 2) : 0; v.multiplyScalar(21.335 - dip); P.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); ball = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: '#fbfbf7', roughness: .32, clearcoat: .7, clearcoatRoughness: .2 })); ball.castShadow = ball.receiveShadow = true; ball.rotation.set(.4, .2, .3); return ball;
  }
  let course; function buildCourse() {
    if (course) return course; course = new THREE.Group(); const r = rng(7);
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#1f6b33'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { x.fillStyle = ['#1b6430', '#257a3b', '#185a2a', '#2c8443'][i & 3]; x.fillRect(r() * 256, r() * 256, 1.5, 3); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(150, 150); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(5200, 64), new THREE.MeshStandardMaterial({ map: t, roughness: 1 })); ground.receiveShadow = true; course.add(ground);
    const N = innerWidth < 700 ? 40000 : 95000, blade = new THREE.BufferGeometry(); blade.setAttribute('position', new THREE.Float32BufferAttribute([-.2, 0, 0, .2, 0, 0, .1, 0, .7, -.16, 0, 0, .16, 0, 0, .42, .1, 1], 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, -.25, .97]).flat(), 3)); 
    const grass = new THREE.InstancedMesh(blade, new THREE.MeshLambertMaterial({ side: 2 }), N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    for (let i = 0; i < N; i++) { const a = r() * 6.283, d = 230 * Math.sqrt(r()) * (.35 + .65 * r()), X = Math.cos(a) * d, Y = Math.sin(a) * d, band = Math.floor((X * .8 + Y * .6) / 62) & 1; e.set(band ? .45 : -.3, (r() - .5) * .6, r() * 6.283); q.setFromEuler(e); const h = 2.1 + r() * 1.1; m.compose(new THREE.Vector3(X, Y, 0), q, new THREE.Vector3(1 + r() * .5, 1, h)); grass.setMatrixAt(i, m); col.setHSL(.355 + r() * .03, .5 + r() * .12, (band ? .25 : .19) + r() * .06); grass.setColorAt(i, col); } grass.receiveShadow = true; course.add(grass);
    const cup = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .5 }), hole = new THREE.Mesh(new THREE.CircleGeometry(54, 64), new THREE.MeshBasicMaterial({ color: '#04140b' })), lip = new THREE.Mesh(new THREE.RingGeometry(51, 55, 64), white), pole = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 620, 20), white); hole.position.z = .6; lip.position.z = 3; pole.rotation.x = Math.PI / 2; pole.position.z = 310; pole.castShadow = true;
    const fg = new THREE.PlaneGeometry(210, 130, 24, 6), fp = fg.attributes.position; for (let i = 0; i < fp.count; i++) { const u = fp.getX(i) + 105; fp.setZ(i, Math.sin(u / 26) * u * .07); } fg.computeVertexNormals(); const flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: '#ff5533', side: 2, roughness: .8 })); flag.rotation.x = Math.PI / 2; flag.position.set(108, 0, 545); flag.castShadow = true; cup.add(hole, lip, pole, flag); cup.position.set(150, 330, 0); course.add(cup);
    const tree = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ roughness: 1 }), 220); for (let i = 0; i < 220; i++) { const a = i / 220 * 6.283 + r() * .03, d = 2700 + r() * 900, s = 150 + r() * 210; m.compose(new THREE.Vector3(Math.cos(a) * d, Math.sin(a) * d, s * .45), q.identity(), new THREE.Vector3(s, s, s * (1 + r() * .7))); tree.setMatrixAt(i, m); tree.setColorAt(i, col.setHSL(.37 + r() * .04, .38, .17 + r() * .1)); } course.add(tree); return course;
  }
  const radius = () => { const d = res ? res.dims : [32, 32, 4]; let r = Math.hypot(d[0], d[1], d[2]) / 2; if (mode === 'studio' && showHolder && res?.holder.length) r = Math.max(r, holderR); if (res?.onBall) return 27 * (1 + ex * .8); if (mode === 'studio' && showBall) r = r * .55 + 26; return r * (1 + ex * (res?.magnet2 && showHolder ? .5 : .35)); };
  let holderR = 0, W = 1, H = 1;
  function pose() {
    const a = W / H, r = radius(), f = Math.tan(cam.fov * Math.PI / 360) * Math.min(1, a * (a < 1 ? .98 : 1)); dist = r / f * 1.28 / zoom;
    if (mode === 'studio') { cam.up.set(0, 1, 0); cam.position.set(0, 0, dist); cam.lookAt(0, 0, 0); cam.setViewOffset(W, H, 0, H * .035, W, H); }
    else { const d = dist * 1.55, c = Math.cos(el); cam.up.set(0, 0, 1); cam.position.set(Math.cos(az) * c * d, Math.sin(az) * c * d, Math.sin(el) * d + (res?.onBall ? 20 : 6)); cam.lookAt(0, 0, res?.onBall ? 24 : 5); cam.setViewOffset(W, H, 0, H * .02, W, H); }
  }
  function layout() {
    if (ball) group.remove(ball); const on = !!res?.onBall;
    const flat = mode !== 'studio', T = res?.T || 3; world.clear(); const mid = res && !flat ? -(res.base.lo[2] + res.base.hi[2]) / 2 + (res.magnet2 && showHolder ? ex * 11 : 0) : 0, pair = res?.magnet2 && showHolder;
    parts.forEach((m, i) => { const k = m.userData; m.visible = k.kind !== 'holder' || (showHolder && !flat); m.position.set(0, 0, mid + ex * (k.second ? -(16 + k.top) : k.kind === 'magnet' ? (pair ? -11 : -9) : k.kind === 'holder' ? -((pair ? 24 : 18) + k.top) : k.i * 6) - (k.kind === 'holder' ? k.seat : 0)); if (k.second) m.visible = showHolder && !flat; else if (k.kind === 'magnet') m.visible = ex > .02 || !k.hidden; if (on) m.position.set(ex * (k.id === 'stencil' ? 26 : -26), 0, k.id === 'stencil' && flat ? -ex * 22.5 : 0); });
    if (flat) { world.add(buildCourse()); group.position.set(0, 0, 1.7 - Math.min(0, res?.base.lo[2] || 0) * .02); group.quaternion.identity(); } else group.position.set(showBall && !on ? -23 : 0, 0, 0);
    if (on) { if (flat) group.position.set(0, 0, 22.6); const b = golfBall(); b.position.set(-ex * 26, 0, 0); group.add(b); dirty = true; return; }
    if (showBall || flat) { const b = golfBall(), w = (res?.dims[0] || 32) / 2; if (flat) b.position.set(-w * .3, w + 27, 22.6); else b.position.set((res?.dims[0] || 32) / 2 + 3, 0, 0); if (flat ? true : showBall) world.add(b); }
    dirty = true;
  }
  function frame() {
    requestAnimationFrame(frame); if (Math.abs(exTo - ex) > .002) { ex += (exTo - ex) * (still ? 1 : .16); layout(); } else if (ex !== exTo) { ex = exTo; layout(); }
    if (goal) { group.quaternion.slerp(goal, still ? 1 : .17); if (group.quaternion.angleTo(goal) < .004) { group.quaternion.copy(goal); goal = null; } dirty = true; }
    if (spinning && !drag) { if (mode === 'studio') group.quaternion.multiply(tq.setFromAxisAngle(Z, .011)); else az += .005; dirty = true; }
    if (velo && !drag) { turn(velo[0], velo[1]); velo = [velo[0] * .93, velo[1] * .93]; if (Math.hypot(...velo) < .08) velo = null; }
    if (dirty && res) { dirty = false; pose(); R.render(scene, cam); }
  }
  const tq = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  function turn(dx, dy) { if (mode === 'studio') { group.quaternion.premultiply(tq.setFromAxisAngle(Y, dx * .009)).premultiply(tq.setFromAxisAngle(X, dy * .009)).normalize(); } else { az -= dx * .007; el = Math.max(.09, Math.min(1.5, el + dy * .006)); } dirty = true; }

  /* pointer: drag turns, two fingers twist and zoom, a still press picks */
  const ray = new THREE.Raycaster(), pts = new Map(); let drag = null, pinch = null;
  const aim = e => { const b = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam); };
  const onFace = e => { aim(e); group.updateMatrixWorld(); const inv = group.matrixWorld.clone().invert(), l = ray.ray.clone().applyMatrix4(inv), z = moving.back ? 0 : res.T - (mode === 'studio' ? (res.base.lo[2] + res.base.hi[2]) / 2 : 0); const t = (z - l.origin.z) / l.direction.z; return Math.abs(l.direction.z) < .12 ? null : [l.origin.x + l.direction.x * t, l.origin.y + l.direction.y * t]; };
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); velo = null; goal = null; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), a: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX), z: zoom }; drag = null; return; } drag = { x: e.clientX, y: e.clientY, far: 0, from: moving && e.button === 0 ? onFace(e) : null, roll: e.shiftKey || e.button === 2 }; });
  canvas.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e);
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()], ang = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX); zoomTo(pinch.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d); if (mode === 'studio') group.quaternion.premultiply(tq.setFromAxisAngle(Z, pinch.a - ang)); pinch.a = ang; dirty = true; return; }
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.hypot(dx, dy);
    if (drag.from) { const p = onFace(e); if (p) { drag.to = [p[0] - drag.from[0], p[1] - drag.from[1]]; for (const m of parts) if (m.userData.id.startsWith('L:' + moving.id)) { m.position.x = drag.to[0]; m.position.y = drag.to[1]; } dirty = true; } return; }
    if (drag.roll && mode === 'studio') { group.quaternion.premultiply(tq.setFromAxisAngle(Z, -dx * .01)); dirty = true; return; }
    turn(dx, dy); velo = [dx, dy]; drag.t = performance.now();
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!drag) return; const D = drag; drag = null; if (D.from && D.to) return on.moved(moving.id, D.to[0], D.to[1]); if (still || performance.now() - (D.t || 0) > 60) velo = null; if (D.far < 5 && e.type === 'pointerup') { aim(e); const h = ray.intersectObjects(parts.filter(m => m.visible))[0]; if (h) on.pick(h.object.userData.id); } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', e => e.preventDefault());
  const zoomTo = z => { zoom = Math.max(.35, Math.min(5, z)); dirty = true; }; canvas.addEventListener('wheel', e => { e.preventDefault(); zoomTo(zoom * Math.exp(-e.deltaY * .0012)); }, { passive: false });
  canvas.tabIndex = 0; canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, -14], ArrowDown: [0, 14] }[e.key]; if (k) { e.preventDefault(); goal = null; turn(...k); } else if (e.key === '+' || e.key === '=') zoomTo(zoom * 1.15); else if (e.key === '-') zoomTo(zoom / 1.15); });
  function size() { const b = stage.getBoundingClientRect(); W = Math.max(50, b.width); H = Math.max(50, b.height); R.setPixelRatio(Math.min(2, devicePixelRatio)); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); dirty = true; } const ro = new ResizeObserver(size); ro.observe(stage); size();

  const meshes = r => { const out = r.parts.map((p, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); const m = new THREE.Mesh(toCreasedNormals(g, .5), material(p.color)); g.dispose(); m.castShadow = m.receiveShadow = true; m.userData = { id: p.id, i }; return m; });
    if (r.magnet) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r.magnet.r, r.magnet.r, r.magnet.t, 48), new THREE.MeshStandardMaterial({ color: '#c9ced1', metalness: .95, roughness: .22 })); m.geometry.rotateX(Math.PI / 2).translate(0, 0, r.magnet.z + r.magnet.t / 2 + .04); m.castShadow = true; m.userData = { id: 'magnet', kind: 'magnet', hidden: r.magnet.z > 0 }; out.push(m);
      if (r.magnet2) { const n = new THREE.Mesh(m.geometry.clone().translate(0, 0, -r.magnet.z - r.magnet.t - .08), m.material.clone()); n.castShadow = true; n.userData = { id: 'magnet2', kind: 'magnet', second: true, top: r.holder[0].pos.reduce((a, v, i) => i % 3 === 2 && v > a ? v : a, -99) - r.holder[0].seat }; out.push(n); } } return out; };
  const holderMesh = p => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); const m = new THREE.Mesh(toCreasedNormals(g, .5), material(p.color)); m.castShadow = m.receiveShadow = true; g.computeBoundingBox(); const b = g.boundingBox; holderR = Math.max(b.max.y, -b.min.y, b.max.x) * 1.02; m.userData = { id: 'holder', kind: 'holder', seat: p.seat, top: b.max.z - p.seat, i: 0 }; return m; };
  function light(name) { const s = SCENES[name]; sun.color.set(s.sun[0]); sun.intensity = s.sun[1]; hemi.color.set(s.sky[0]); hemi.groundColor.set(s.sky[1]); hemi.intensity = s.sky[2]; hemi.position.set(0, name === 'studio' ? 1 : 0, name === 'studio' ? .4 : 1); sun.position.set(...(s.at || [-55, 85, 110])); const c = sun.shadow.camera, q = name === 'studio' ? 75 : 130; c.left = c.bottom = -q; c.right = c.top = q; c.near = 5; c.far = 520; c.updateProjectionMatrix(); scene.environmentIntensity = s.env; scene.fog = s.fog ? new THREE.Fog(s.fog, 500, 3800) : null; }
  light('studio'); frame();
  const dispose = list => list.forEach(m => { group.remove(m); m.geometry.dispose(); m.material.dispose(); });
  return {
    show(r, f) { dispose(parts); res = r; finish = f; parts = meshes(r); if (r.holder.length) parts.push(holderMesh(r.holder[0])); parts.forEach(m => group.add(m)); layout(); },
    scene(n) { mode = n; const s = SCENES[n]; stage.style.background = s.bg || ''; for (const id of ['air', 'shade']) stage.querySelector('#' + id).style.display = n === 'studio' ? '' : 'none'; light(n); zoom = 1; if (n === 'studio') group.quaternion.copy(front); else { az = -1.15; el = .5; } for (const m of parts) if (m.userData.kind !== 'magnet') { const c = '#' + m.material.color.getHexString(); m.material.dispose(); m.material = material(c); } layout(); },
    view(v) { zoom = 1; spinning = false; velo = null; if (mode !== 'studio') { if (v === 'face') { el = 1.5; az = -Math.PI / 2; } else if (v === 'edge') { el = .1; az = -Math.PI / 2; } else if (v === 'ball') { el = .95; az = -1.4; } else { el = .5; az = -1.15; } } else goal = new THREE.Quaternion().setFromEuler(new THREE.Euler(...{ tilt: [-.62, .34, .1], apart: [-1.2, .1, .12], ball: [-.36, .2, .03], face: [0, 0, 0], back: [0, Math.PI, 0], edge: [-Math.PI / 2, 0, 0] }[v])); dirty = true; },
    spin(v) { spinning = v; }, explode(v) { exTo = v ? 1 : 0; dirty = true; }, ball(v) { showBall = v; layout(); }, holder(v) { showHolder = v; layout(); }, move(v) { moving = v; canvas.classList.toggle('move', !!v); }, redraw() { dirty = true; }, get mode() { return mode; },
    thumb(r, f, out) {       // a small picture of any design, drawn in a corner of the same canvas
      const keep = finish, km = mode; finish = f; mode = 'studio'; const list = meshes(r).filter(m => m.userData.kind !== 'magnet'), g = new THREE.Group(), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(24, 1, 1, 1000), l = new THREE.DirectionalLight('#fff6e2', 2.8), px = Math.floor(Math.min(240, W, H)); finish = keep; mode = km; list.forEach(m => g.add(m)); g.rotation.set(-.55, .3, .06); g.position.z = 0; l.position.set(-50, 80, 100); s.add(g, l, new THREE.HemisphereLight('#fff', '#3c7a5c', .6)); s.environment = scene.environment; s.environmentIntensity = .75; c.position.z = Math.hypot(r.dims[0], r.dims[1]) * 2.05;
      const pr = R.getPixelRatio(); R.setPixelRatio(1); R.setSize(px, px, false); R.render(s, c); const x = out.getContext('2d'); out.width = out.height = 240; x.drawImage(canvas, 0, 0, px, px, 0, 0, 240, 240); list.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); R.setPixelRatio(pr); R.setSize(W, H, false); pose(); if (res) R.render(scene, cam);
    },
    picture() {
      const w = 1600, h = 1200, pr = R.getPixelRatio(), oW = W, oH = H; W = w; H = h; R.setPixelRatio(1); R.setSize(w, h, false); cam.aspect = w / h; pose(); cam.updateProjectionMatrix(); R.render(scene, cam);
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const stops = { studio: [[0, '#1f8a50'], [1, '#0b4a2f']], day: [[0, '#5fb2e6'], [.4, '#cfeaf5'], [.48, '#9fc9a8'], [1, '#2c8a4d']], sunset: [[0, '#3b3a78'], [.26, '#d9677a'], [.42, '#ffb36b'], [.5, '#6d6a45'], [1, '#27562f']], night: [[0, '#050b1c'], [.42, '#102646'], [.5, '#0b2419'], [1, '#06180f']] }[mode], g = x.createLinearGradient(0, 0, 0, h); stops.forEach(s => g.addColorStop(...s)); x.fillStyle = g; x.fillRect(0, 0, w, h);
      if (mode === 'studio') { x.save(); x.translate(w / 2, h / 2); x.rotate(-.5); x.fillStyle = '#ffffff12'; for (let i = -14; i < 14; i += 2) x.fillRect(i * 90, -1200, 90, 2400); x.restore(); } x.drawImage(canvas, 0, 0);
      W = oW; H = oH; R.setPixelRatio(pr); R.setSize(W, H, false); cam.aspect = W / H; pose(); cam.updateProjectionMatrix(); R.render(scene, cam); return new Promise(ok => c.toBlob(ok, 'image/png'));
    }
  };
}
