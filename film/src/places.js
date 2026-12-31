// The places the film happens in: wood, plaster, sky, hills, trees, plants and water. All drawn here, nothing downloaded.
import * as THREE from 'three';
import { block, clamp, drawn, group, matte, mesh, mix, solid } from './kit.js';

/* Smooth noise that is the same every time. */
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
export function fbm(x, y, n = 5) { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += a * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 9; a *= .5; } return s; }
export const random = (seed) => () => hash(seed++, 7919);
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const step = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

/** A texture worked out pixel by pixel. at(u, v) returns [r, g, b] from 0 to 255. */
function painted(w, h, at, repeat) {
  const t = drawn(w, h, (g) => { const d = g.createImageData(w, h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = at(x / w, y / h); d.data[i++] = c[0]; d.data[i++] = c[1]; d.data[i++] = c[2]; d.data[i++] = 255; } g.putImageData(d, 0, 0); });
  if (repeat) { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.repeat.set(...repeat); } return t;
}
/** Boards with grain running along them. */
export function wood(light, dark, { boards = 5, repeat } = {}) {
  const a = rgb(light), b = rgb(dark);
  return painted(1400, 1000, (u, v) => {
    const n = Math.floor(v * boards), y = v * boards - n, shift = hash(n, 3) * 50, wave = fbm(u * 2.2 + shift, y * 1.6 + shift, 3);
    const rings = .5 + .5 * Math.sin((y * 5 + wave * 9) * 6.28), pores = noise(u * 26 + shift, v * boards * 95), line = fbm(u * 7 + shift, y * 26, 3);
    let k = .16 + rings * .2 + pores * .16 + line * .34 + (hash(n, 9) - .5) * .22; const gap = Math.min(y, 1 - y) * 1000 / boards; if (gap < 2.4) k += .5 * (1 - gap / 2.4);
    return a.map((c, i) => mix(c, b[i], clamp(k)));
  }, repeat);
}
/** Hand-finished plaster. */
export const plaster = (color, strength = .16, repeat = [1, 1]) => { const a = rgb(color); return painted(900, 900, (u, v) => { const k = 1 + (fbm(u * 5, v * 7, 5) - .5) * strength * 2 + (noise(u * 260, v * 260) - .5) * strength * .35; return a.map((c) => clamp(c * k, 0, 255)); }, repeat); };
/** Woven felt. */
export const felt = (color) => { const a = rgb(color); return painted(1000, 700, (u, v) => { const k = .86 + noise(u * 420, v * 300) * .2 + noise(u * 90, v * 700) * .1 + fbm(u * 6, v * 4, 3) * .1; return a.map((c) => clamp(c * k, 0, 255)); }); };

/** A sky with layers of cloud. stops: [height from the horizon 0 to 1, colour]. */
export function sky(stops, { clouds = 0, cloud = '#ffffff', stars = 0, w = 170, h = 60, y = 24, z = -75, seed = 0 } = {}) {
  const cs = stops.map(([k, c]) => [k, rgb(c)]), white = rgb(cloud);
  const map = painted(1600, 800, (u, v) => {
    const k = 1 - v; let i = 0; while (i < cs.length - 2 && k > cs[i + 1][0]) i++;
    const f = step(cs[i][0], cs[i + 1][0], k); let c = cs[i][1].map((q, j) => mix(q, cs[i + 1][1][j], f));
    if (clouds) { const p = 1.3 - k, m = fbm(u * 9 * p + seed, v * 20 * p + seed, 6), a = step(.5, .74, m) * clouds * step(.02, .2, k); c = c.map((q, j) => mix(q, white[j], a)); }
    return c.map((q) => q + (hash(u * 1e5 | 0, v * 1e5 | 0) - .5) * 2);
  });
  const g = map.image.getContext('2d'), r = random(40); for (let i = 0; i < stars; i++) { const a = r(); g.globalAlpha = .25 + a * a * .75; g.fillStyle = '#fff'; g.beginPath(); g.arc(r() * 1600, r() * 640, .5 + a * a * 1.1, 0, 7); g.fill(); }
  const s = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, fog: false }), 0, y, z); s.castShadow = s.receiveShadow = false; return s;
}
/** Rolling land, flat where the action is. rise: how high it gets by the far end. */
export function land({ color, color2 = color, w = 130, near = 14, far = -70, flat = -8, rise = 9, rough = 1, seed = 0, furrows = 0, y = 0 }) {
  const d = near - far, g = new THREE.PlaneGeometry(w, d, 190, 130); g.rotateX(-Math.PI / 2); g.translate(0, 0, (near + far) / 2);
  const p = g.attributes.position, a = new THREE.Color(color), b = new THREE.Color(color2), col = new Float32Array(p.count * 3), c = new THREE.Color();
  const height = (x, z) => { const k = clamp((flat - z) / (flat - far)); return k <= 0 ? 0 : step(0, .12, k) * (k ** 1.1 * rise * (.25 + 1.5 * fbm(x * .045 + seed, z * .05 + seed, 4)) + (fbm(x * .16 + seed, z * .16, 3) - .45) * 1.6 * rough); };
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, height(x, z)); c.copy(a).lerp(b, clamp(fbm(x * .12 + seed + 5, z * .12, 4) * 2 - .5)); c.toArray(col, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const grain = painted(700, 700, (u, v) => { const row = furrows ? Math.sin(v * furrows * 6.28 + fbm(u * 3, v * 3, 2) * 5) * 7 : 0, k = 222 + (noise(u * 240, v * 240) - .5) * 34 + (fbm(u * 14, v * 14, 4) - .5) * 46 + row; return [k, k, k]; }, [w / 14, d / 14]);
  const m = mesh(g, matte('#ffffff', { vertexColors: true, map: grain }), 0, y, 0); m.castShadow = false; m.userData.height = (x, z) => height(x, z) + y; return m;
}
/** Trees standing on the land. kind: 'pine' or 'round'. */
export function trees(ground, n, { color, kind = 'pine', from = -14, to = -60, spread = 50, clear = 0, size = 1, seed = 3 }) {
  const parts = kind === 'pine' ? [[new THREE.ConeGeometry(.62, 1.5, 12), .95], [new THREE.ConeGeometry(.46, 1.25, 12), 1.65]] : [[new THREE.SphereGeometry(.75, 18, 14), 1.25]];
  parts.push([new THREE.CylinderGeometry(.08, .11, .7, 8), .3]);
  const g = group(), r = random(seed), spots = []; while (spots.length < n) { const x = (r() - .5) * spread * 2, z = mix(from, to, r()); if (Math.abs(x) < clear || fbm(x * .09 + seed, z * .09, 3) < .4) continue; spots.push([x, ground.userData.height(x, z) - .1, z, size * (.7 + r() * .8), r()]); }
  parts.forEach(([geo, y], i) => { geo.translate(0, y, 0); const m = new THREE.InstancedMesh(geo, matte(i === parts.length - 1 ? '#5b4636' : '#ffffff'), n), o = new THREE.Object3D(), c = new THREE.Color(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    spots.forEach(([x, py, z, s, q], j) => { o.position.set(x, py, z); o.scale.set(s, s * (.9 + q * .35), s); o.updateMatrix(); m.setMatrixAt(j, o.matrix); if (i < parts.length - 1) m.setColorAt(j, c.set(color).multiplyScalar(.75 + q * .5)); }); g.add(m); });
  return g;
}

/** One long leaf, arching away from its stem. */
function blade(length, width, bend, material) {
  const g = new THREE.PlaneGeometry(1, 1, 6, 18), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getY(i) + .5, s = p.getX(i) * 2, w = width * Math.sin(Math.PI * Math.min(1, k * .93 + .05)) ** .75, a = k * bend; p.setXYZ(i, s * w / 2, length * Math.sin(a) / bend, length * (1 - Math.cos(a)) / bend + Math.abs(s) * w * .16); }
  g.computeVertexNormals(); return mesh(g, material);
}
/** A plant in a pot. sway moves it. */
export function plant({ pot = '#f1ead9', leaf = '#46946e', n = 15, height = 2.6, seed = 1, bare = false } = {}) {
  const g = group(), r = random(seed * 100), green = [0, 1, 2].map((i) => matte(new THREE.Color(leaf).multiplyScalar(.8 + i * .22), { side: THREE.DoubleSide })), stems = [];
  if (!bare) { const p = [[0, 0], [.5, 0], [.56, .05], [.7, .95], [.72, 1], [.64, 1], [.6, .9], [0, .88]].map(([x, y]) => new THREE.Vector2(x, y)); g.add(mesh(new THREE.LatheGeometry(p, 48), solid(pot, { roughness: .7, clearcoat: .15 }))); }
  for (let i = 0; i < n; i++) { const b = blade(height * (.65 + r() * .5), .42 + r() * .22, .7 + r() * 1.1, green[i % 3]), h = group(b); h.position.y = bare ? 0 : .85; h.rotation.y = i * 2.4 + r() * .5; b.rotation.x = .1 + r() * .3; g.add(h); stems.push([b, b.rotation.x, r() * 6]); }
  g.sway = (t) => stems.forEach(([b, x, q]) => { b.rotation.x = x + Math.sin(t * 1.1 + q) * .025; }); return g;
}
/** Things that are only seen as the shadow they throw: a window and the branch outside it. Placed along the light, at a distance. */
export function shade(scene, key, { far = 13, window: [w, h, cols, rows] = [9, 9, 2, 2], branches = 5, seed = 2, at = [0, 0, 0] } = {}) {
  const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), g = group(), r = random(seed * 50), sprigs = [];
  const add = (m) => { m.material = hidden; m.receiveShadow = false; m.castShadow = true; g.add(m); return m; }, slab = (a, b, x, y) => add(mesh(new THREE.BoxGeometry(a, b, .1), hidden, x, y, 0));
  if (w) { for (let i = 1; i < cols; i++) slab(.24, h, w * (i / cols - .5), 0); for (let i = 1; i < rows; i++) slab(w, .3, 0, h * (i / rows - .5)); slab(14, h + 28, -w / 2 - 7, 0); slab(14, h + 28, w / 2 + 7, 0); slab(w, 14, 0, h / 2 + 7); slab(w, 14, 0, -h / 2 - 7); }
  for (let i = 0; i < branches; i++) { const s = group(), len = 4 + r() * 2.5; for (let j = 0; j < 13; j++) { const k = j / 13, m = mesh(new THREE.CircleGeometry(.5, 12), hidden, k * len, (j % 2 ? 1 : -1) * .34, 0); m.scale.set(1.05 * (1.1 - k * .5), .36, 1); m.rotation.z = (j % 2 ? 1 : -1) * .75; m.receiveShadow = false; m.castShadow = true; s.add(m); } s.position.set(-(w || 10) / 2 - .6, h * (.42 - i / branches * .95), .4); s.rotation.z = -.45 + r() * .7; g.add(s); sprigs.push([s, s.rotation.z, r() * 6]); }
  g.position.set(...at).add(new THREE.Vector3(...key).normalize().multiplyScalar(far)); g.lookAt(...at); scene.add(g);
  return (t) => sprigs.forEach(([s, z, q]) => { s.rotation.z = z + Math.sin(t * .9 + q) * .035; });
}
/** A wall at z with a real opening in it, a frame, and a sill. */
export function wallWithWindow({ z, map, frame, x = 0, y = 5, w = 12, h = 8, cols = 3, rows = 2, wide = 70, tall = 40, low = -6 }) {
  const wall = matte('#ffffff', { map }), g = group(), part = (a, b, px, py) => { const m = mesh(new THREE.BoxGeometry(a, b, .7), wall, px, py, z - .35), uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * a + px) / 14, (uv.getY(i) * b + py) / 14); m.castShadow = false; g.add(m); };
  const L = x - w / 2, R = x + w / 2, B = y - h / 2, T = y + h / 2; part(L + wide / 2, tall, (L - wide / 2) / 2, low + tall / 2); part(wide / 2 - R, tall, (R + wide / 2) / 2, low + tall / 2); part(w, low + tall - T, x, (T + low + tall) / 2); part(w, B - low, x, (B + low) / 2);
  const f = solid(frame, { roughness: .6, clearcoat: .2 }); for (let i = 0; i <= cols; i++) { const s = i % cols ? .16 : .3; g.add(block(s, h + .3, .3, .04, f, L + w * i / cols, y, z - .2)); } for (let i = 0; i <= rows; i++) { const s = i % rows ? .16 : .3; g.add(block(w + .3, s, .3, .04, f, x, B + h * i / rows, z - .2)); }
  g.add(block(w + 1, .22, 1.1, .06, f, x, B - .12, z + .35)); g.traverse((m) => { m.castShadow = false; }); return g;
}
/** A curtain hanging in folds. */
export function curtain(w, h, color, x, y, z) {
  const g = new THREE.PlaneGeometry(w, h, 90, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), k = p.getY(i) / h; p.setZ(i, Math.sin(u * 7 + Math.sin(k * 3) * .4) * .2 + Math.sin(u * 3.1 + 1) * .12); } g.computeVertexNormals();
  const m = mesh(g, matte(color, { side: THREE.DoubleSide }), x, y, z); m.castShadow = false; return m;
}
/** A running track seen from the start line, with its rubber grain, lanes and numbers. */
export function track(color, { lane = 2.4, w = 60, near = 16, far = -34, line = 1.6 } = {}) {
  const a = rgb(color), d = near - far, base = painted(1000, 1000, (u, v) => { const k = .9 + (noise(u * 330, v * 330) - .5) * .42 + (fbm(u * 8, v * 8, 4) - .5) * .28; return a.map((c) => clamp(c * k + (hash(u * 9e4 | 0, v * 9e4 | 0) > .985 ? 26 : 0), 0, 255)); }, [w / 9, d / 9]);
  const g = group(), floor = mesh(new THREE.PlaneGeometry(w, d), matte('#ffffff', { map: base }), 0, 0, (near + far) / 2); floor.rotation.x = -Math.PI / 2; floor.castShadow = false; g.add(floor);
  const white = matte('#f4f6ff'), strip = (sx, sz, x, z) => { const s = mesh(new THREE.PlaneGeometry(sx, sz), white, x, .012, z); s.rotation.x = -Math.PI / 2; s.castShadow = false; g.add(s); };
  const n = Math.floor(w / lane / 2); for (let i = -n; i < n; i++) { const x = (i + .5) * lane; strip(.11, d, x, (near + far) / 2); } strip(w, .22, 0, line);
  return g;
}
/** Still water: a dark, see-through surface over an upside-down copy of whatever stands above it. */
export function water(scene, y, color, copies, opacity = .62) {
  const under = group(...copies.map((c) => c.clone())); under.scale.y = -1; under.position.y = 2 * y; under.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = false; }); scene.add(under);
  // Like real water, it mirrors the far side and shows its own dark colour close by.
  const g = new THREE.PlaneGeometry(240, 120, 1, 240), v = g.attributes.position, c = new THREE.Color(color), rgba = new Float32Array(v.count * 4);
  for (let i = 0; i < v.count; i++) rgba.set([c.r, c.g, c.b, mix(opacity, .9985, step(-1, 5.5, -30 - v.getY(i)))], i * 4); g.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
  const s = mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false }), 0, y, -30); s.rotation.x = -Math.PI / 2; s.castShadow = s.receiveShadow = false; s.renderOrder = 2; scene.add(s); return under;
}
