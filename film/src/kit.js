// The parts every scene is made from: one easing, the brand's colours, rounded solids, printed faces and 3D letters.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';

export const C = { night: '#05070f', cream: '#f4e3b5', blue: '#4c7dff', cobalt: '#0a3cff', pale: '#edf2ff', mint: '#53e0b5', ink: '#0c1228' };
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, k) => a + (b - a) * k;
/** The one easing in the film: leaves quickly, settles slowly. */
export const ease = (t, from, to) => 1 - (1 - clamp((t - from) / (to - from))) ** 4;
/** A ball falling and bouncing to rest: height at time t after the drop. */
export function bounce(t, height, fall = .42, keep = .3) {
  if (t < 0) return height;
  if (t < fall) return height * (1 - (t / fall) ** 2);
  t -= fall; let h = height;
  for (let i = 0; i < 4; i++) { h *= keep; const d = 2 * fall * Math.sqrt(h / height); if (t < d) return 4 * h * (t / d) * (1 - t / d); t -= d; }
  return 0;
}
/** How far a landing flattens the ball: 1 at the moment of contact, gone shortly after. */
export const squash = (t, at, size = .22) => (t < at ? 0 : size * Math.exp(-(t - at) * 14) * Math.cos((t - at) * 26));

export const solid = (color, more = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .42, clearcoat: .5, clearcoatRoughness: .25, ...more });
export const matte = (color, more = {}) => new THREE.MeshLambertMaterial({ color, ...more });
export function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
}
export const block = (w, h, d, r, material, x, y, z) => mesh(new RoundedBoxGeometry(w, h, d, 6, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)), material, x, y, z);
export const group = (...parts) => { const g = new THREE.Group(); if (parts.length) g.add(...parts); return g; };

function rounded(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
/** A flat rounded sheet with a picture on it. */
export function sheet(w, h, r, material) {
  const g = new THREE.ShapeGeometry(rounded(w, h, r), 16), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5);
  return mesh(g, material);
}
/** A plate with a thickness, its face printed or lit. Face towards +z. */
export function plate(w, h, d, r, side, face) {
  const g = new THREE.ExtrudeGeometry(rounded(w, h, r), { depth: d, bevelEnabled: true, bevelSize: d * .28, bevelThickness: d * .28, bevelSegments: 4, curveSegments: 16 });
  g.translate(0, 0, -d);
  const front = sheet(w, h, r, face); front.position.z = d * .28 + .004; front.castShadow = false;
  return group(mesh(g, side), front);
}
/** The app's own screens. Unlit, so their colours stay exact. */
export const lit = (map) => new THREE.MeshBasicMaterial({ map });

const pictures = new THREE.TextureLoader();
export async function picture(name) {
  const t = await pictures.loadAsync(`/assets/${name}.webp`);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
/** Something drawn on a canvas, as a picture. */
export function drawn(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
export function write(g, text, x, y, size, color, { weight = 600, align = 'left', track = -.03, font = 'Inter Tight' } = {}) {
  g.font = `${weight} ${size}px "${font}"`; g.letterSpacing = `${track * size}px`; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = color; g.fillText(text, x, y);
}
export const widthOf = (text, size, weight = 600) => { const g = document.createElement('canvas').getContext('2d'); g.font = `${weight} ${size}px "Inter Tight"`; g.letterSpacing = `${-.03 * size}px`; return g.measureText(text).width; };

let outlines;
export const loadLetters = async () => { outlines = await (await fetch('/assets/letters.json')).json(); };
/** A shelf for 3D letters to stand on, notched at the front where a letter hangs below the line. Its top is y = 0. */
export function shelf(words, from, to, back, front, height, material) {
  const holes = words.flatMap((w) => w.children.map((m) => { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; return b.min.y < -.2 && [w.position.x + m.userData.x + b.min.x - .08, w.position.x + m.userData.x + b.max.x + .08, b.min.z - .06]; }).filter(Boolean));
  const cut = holes[0][2], g = group(block(to - from, height, cut + back, .02, material, (from + to) / 2, -height / 2, (cut - back) / 2)); let x = from;
  for (const [a, b] of [...holes, [to, to]]) { g.add(block(a - x, height, front - cut + .02, .02, material, (x + a) / 2, -height / 2, (cut + front) / 2)); x = b; } return g;
}
/** 3D letters standing on y = 0, starting at x = 0, from the font's real outlines. */
export function letters(word, height, depth, material) {
  const { width, letters: list } = outlines[word], k = height / outlines.em, g = group(), loader = new SVGLoader();
  for (const { x, d } of list) {
    const shapes = loader.parse(`<svg><path d="${d}"/></svg>`).paths.flatMap((p) => SVGLoader.createShapes(p));
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: depth / k, bevelEnabled: true, bevelSize: 9, bevelThickness: 14, bevelSegments: 5, curveSegments: 14 });
    geo.scale(k, k, k); geo.translate(0, 0, -depth / 2);
    const m = mesh(geo, material, x * k); m.userData.x = x * k; g.add(m);
  }
  g.userData.width = width * k; return g;
}
export function sun(radius = .5) {
  const m = mesh(new THREE.SphereGeometry(radius, 64, 48), solid(C.cream, { roughness: .42, clearcoat: 1, clearcoatRoughness: .34 }));
  m.userData.r = radius;
  /** Puts the ball so it touches y, flattened by k, and rolled by an angle. */
  m.rest = (x, y, z, k = 0) => { m.scale.set(1 + k / 2, 1 - k, 1 + k / 2); m.position.set(x, y + radius * (1 - k), z); };
  return m;
}
