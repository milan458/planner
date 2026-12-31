// The film: six scenes, each a function of its own time in seconds. window.draw(t, samples) paints the frame at time t.
import * as THREE from 'three';
import { C, block, bounce, clamp, drawn, ease, group, letters, lit, loadLetters, matte, mesh, mix, picture, plate, sheet, shelf, solid, squash, sun, widthOf, write } from './kit.js';
import { H, W, stage } from './stage.js';

await Promise.all(['600 40px "Inter Tight"', '500 40px "Inter Tight"', '600 40px Inter'].map((f) => document.fonts.load(f)));
await loadLetters();
const names = ['today', 'trends', 'training', 'calendar', 'review', 'body', 'energy', 'session', 'readiness', 'run', 'night', 'week'];
const pics = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await picture(n)])));
const { light, frame } = stage(document.getElementById('c'));

const world = (back) => { const s = new THREE.Scene(); s.userData.back = back; return s; };
const lens = (fov) => new THREE.PerspectiveCamera(fov, W / H, .1, 200);
const floor = (scene, color, y = 0) => { const f = mesh(new THREE.PlaneGeometry(120, 120), matte(color), 0, y, 0); f.rotation.x = -Math.PI / 2; f.castShadow = false; scene.add(f); return f; };
const look = (cam, from, to) => { cam.position.set(...from); cam.lookAt(...to); return cam.position.distanceTo(new THREE.Vector3(...to)); };
const lerp3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));

/* Things used in more than one scene. */
function mug(color) {
  const p = [[0, 0], [.62, 0], [.7, .06], [.72, .2], [.72, 1.3], [.68, 1.36], [.62, 1.3], [.62, .2], [0, .16]].map(([x, y]) => new THREE.Vector2(x, y));
  const cup = mesh(new THREE.LatheGeometry(p, 64), solid(color)), coffee = mesh(new THREE.CircleGeometry(.62, 48), solid('#3a2114', { roughness: .15 }), 0, 1.12, 0);
  coffee.rotation.x = -Math.PI / 2; const ear = mesh(new THREE.TorusGeometry(.36, .11, 20, 40), solid(color), .78, .7, 0);
  return group(cup, coffee, ear);
}
function dumbbell(color) {
  const g = group(), bar = mesh(new THREE.CylinderGeometry(.13, .13, 1.5, 32), solid('#c9d2ea', { metalness: .5, roughness: .3 })); bar.rotation.z = Math.PI / 2; bar.position.y = .55; g.add(bar);
  for (const s of [-1, 1]) for (const [x, r] of [[.72, .55], [1.0, .42]]) { const w = mesh(new THREE.CylinderGeometry(r, r, .26, 6), solid(color)); w.rotation.set(0, 0, Math.PI / 2); w.rotation.order = 'ZXY'; w.position.set(s * x, .55 * Math.cos(Math.PI / 6) + .02, 0); g.add(w); }
  return g;
}
function laptop(map) {
  const shell = solid('#cfd6e6', { metalness: .35, roughness: .38 }), g = group(), w = 6.4, h = 4;
  g.add(block(w + .3, .2, 4.4, .1, shell, 0, .1, 0));
  const keys = drawn(1200, 700, (c, W2, H2) => { c.fillStyle = '#aab3c8'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#1b2136'; for (let r = 0; r < 5; r++) for (let k = 0; k < 13; k++) { if (r === 4 && k > 3 && k < 8) continue; c.beginPath(); c.roundRect(20 + k * 90, 20 + r * 82, 78, 70, 12); c.fill(); } c.beginPath(); c.roundRect(20 + 4 * 90, 20 + 4 * 82, 4 * 90 - 12, 70, 12); c.fill(); c.fillStyle = '#b9c2d6'; c.beginPath(); c.roundRect(400, 470, 400, 215, 22); c.fill(); });
  const deck = sheet(5.8, 3.4, .1, new THREE.MeshStandardMaterial({ map: keys, roughness: .6 })); deck.rotation.x = -Math.PI / 2; deck.position.set(0, .205, .2); deck.castShadow = false; g.add(deck);
  const lid = group(plate(w + .26, h + .26, .13, .2, shell, new THREE.MeshPhysicalMaterial({ color: '#070a14', roughness: .3 })));
  const screen = sheet(w, h, .1, lit(map)); screen.position.z = .055; screen.castShadow = screen.receiveShadow = false; lid.add(screen);
  const shade = sheet(w, h, .1, new THREE.MeshBasicMaterial({ color: '#05070f', transparent: true })); shade.position.z = .06; shade.castShadow = shade.receiveShadow = false; lid.add(shade);
  lid.position.set(0, (h + .26) / 2 + .12, 0); const hinge = group(lid); hinge.position.set(0, .12, -2.12); hinge.rotation.x = -.2; g.add(hinge);
  /** How awake the screen is, 0 to 1. */
  g.wake = (k) => { shade.material.opacity = 1 - k; shade.visible = k < 1; }; g.screen = screen; return g;
}
/** A message card, sized to its words. */
function note(small, big, color, ink, size = 1) {
  const pad = 70, w = Math.ceil(Math.max(widthOf(big, 92), widthOf(small, 46, 500)) + pad * 2), h = 270;
  const face = drawn(w, h, (g) => { g.fillStyle = color; g.fillRect(0, 0, w, h); g.globalAlpha = .72; write(g, small, pad, 106, 46, ink, { weight: 500 }); g.globalAlpha = 1; write(g, big, pad, 200, 92, ink); });
  return plate(w / 300 * size, h / 300 * size, .16 * size, .24 * size, solid(color), new THREE.MeshPhysicalMaterial({ map: face, roughness: .5, clearcoat: .3 }));
}

/* 1. The problem. A desk at sunrise. The ball rolls onto the watch, and everything has something to say. */
function problem() {
  const scene = world('#c3d3ff'), cam = lens(30), ball = sun(.42);
  light(scene, { key: [-7, 9, -3],  soft: 1.3, size: 10 }); floor(scene, '#8fabff');
  // The window the light comes through. It only shows in the shadows.
  for (const [x, z, w, d] of [[-9.5, -4.4, .35, 14], [-9.5, -4.4, 14, .35]]) { const b = mesh(new THREE.BoxGeometry(w, .1, d), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), x, 12.2, z); b.receiveShadow = false; scene.add(b); }
  const strap = solid('#0c1228', { roughness: .7, clearcoat: .1 }), glass = drawn(700, 700, (g, w) => {
    g.fillStyle = '#05070f'; g.fillRect(0, 0, w, w); g.lineWidth = 34; g.lineCap = 'round';
    g.strokeStyle = '#1b2747'; g.beginPath(); g.arc(350, 350, 262, 0, 7); g.stroke(); g.strokeStyle = C.blue; g.beginPath(); g.arc(350, 350, 262, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 444 / 480); g.stroke();
    write(g, '7h 24m', 350, 372, 122, '#fff', { align: 'center' }); write(g, 'asleep', 350, 448, 56, '#a9b8e6', { align: 'center', weight: 500 });
  });
  const face = sheet(1.5, 1.5, .4, new THREE.MeshBasicMaterial({ map: glass })); face.rotation.x = -Math.PI / 2; face.position.y = .575; face.castShadow = false;
  const watch = group(block(1.86, .5, 1.86, .24, solid('#d5dcec', { metalness: .5, roughness: .3 }), 0, .32, 0), block(1.2, .16, 1.9, .08, strap, 0, .2, 1.7), block(1.2, .16, 1.9, .08, strap, 0, .2, -1.7), face, block(.12, .22, .4, .05, solid(C.cream), .96, .34, 0));
  watch.position.set(-.5, 0, .75); watch.rotation.y = .16; scene.add(watch);
  const paper = (w, h, paint) => { const p = plate(w, h, .03, .04, matte('#fff'), matte('#fff', { map: drawn(w * 260, h * 260, (g, a, b) => { g.fillStyle = '#fff'; g.fillRect(0, 0, a, b); paint(g, a, b); }) })); p.rotation.order = 'YXZ'; p.rotation.x = -Math.PI / 2; p.position.y = .04; scene.add(p); return p; };
  const plan = paper(3.5, 4.3, (g, w) => {
    write(g, 'Half marathon', 60, 124, 84, C.ink); write(g, 'Week 1 of 12', 60, 186, 44, '#5a6690', { weight: 500 });
    ['Lower body', 'Easy run', 'Tempo run', 'Upper body', 'Rest', 'Long run', 'Easy ride'].forEach((s, i) => { const y = 290 + i * 118; g.fillStyle = i === 2 ? C.cream : '#eef2ff'; g.beginPath(); g.roundRect(48, y - 58, w - 96, 98, 18); g.fill(); write(g, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i], 78, y + 8, 44, '#5a6690', { weight: 500 }); write(g, s, 220, y + 8, 46, C.ink); });
  }); plan.position.set(-4.5, .04, -.75); plan.rotation.y = .16;
  const month = paper(4.3, 3.7, (g, w) => {
    write(g, 'December', 54, 118, 84, C.ink); const cell = (w - 108) / 7;
    'MTWTFSS'.split('').forEach((d, i) => write(g, d, 54 + cell * (i + .5), 190, 36, '#5a6690', { align: 'center' }));
    for (let d = 1; d <= 31; d++) { const i = d, x = 54 + cell * (i % 7 + .5), y = 274 + Math.floor(i / 7) * 136; if (d === 30) { g.fillStyle = C.cream; g.beginPath(); g.arc(x, y - 14, 48, 0, 7); g.fill(); } write(g, String(d), x, y, 42, C.ink, { align: 'center', weight: 500 }); }
    g.strokeStyle = C.cobalt; g.lineWidth = 7; g.beginPath(); g.ellipse(54 + cell * 2.5, 274 + 4 * 136 - 14, 62, 54, -.2, .3, 6.9); g.stroke();
  }); month.position.set(3.75, .04, -1.35); month.rotation.y = -.13;
  const cup = mug(C.cobalt); cup.position.set(5.6, 0, 2.5); cup.rotation.y = -.7; scene.add(cup);
  const bell = dumbbell('#23305c'); bell.position.set(2.55, 0, 2.5); bell.rotation.y = -.35; scene.add(bell);
  const pen = group(mesh(new THREE.CylinderGeometry(.075, .075, 2.3, 24), solid(C.cream)), mesh(new THREE.ConeGeometry(.075, .24, 24), matte('#e9c99a'), 0, 1.27, 0)); pen.rotation.set(0, -.1, Math.PI / 2, 'YXZ'); pen.position.set(4.5, .09, 1.05); scene.add(pen);
  scene.add(ball);
  // The cards fly up to places in front of the camera. [card, x, y, tilt, where it starts, when]
  const air = group(); scene.add(air);
  const cards = [
    [note('Your watch', '36 min short on sleep', '#ffffff', C.ink), -1.95, 1.22, .06, [-.2, -.7], 1.05],
    [note('Your plan', 'Tempo run, 6 PM', C.blue, '#ffffff'), -2.4, -1.12, -.05, [-2.4, 0], 1.9],
    [note('Your calendar', 'Dentist, 10 AM', '#0c1228', '#ffffff'), 2.45, 1.02, -.06, [2, .4], 2.75],
    [note('You', 'How hard should I go?', C.cream, '#241c05', 1.3), .25, -.05, .025, [0, -.4], 3.8],
  ];
  for (const [c] of cards) air.add(c);
  return (t) => {
    const roll = ease(t, -.2, 1), x = mix(-7.6, -.5, roll), z = mix(-3.4, .75, roll), hop = t < .62 ? 0 : 1.05 * Math.sin(Math.PI * clamp((t - .62) / .38));
    ball.rest(x, t < 1 ? Math.max(hop, t > .8 ? .58 : 0) : .58, z, squash(t, 1)); ball.rotation.z = -x;
    // Then it hops off, so the watch can be read, and waits on the desk.
    if (t > 1.7) { const k = clamp((t - 1.7) / .5); ball.rest(mix(-.5, 1, k), mix(.58, 0, k) + 4 * k * (1 - k), mix(.75, 3, k), squash(t, 2.2)); }
    const focus = look(cam, [0, mix(13.4, 12.5, ease(t, 0, 6)), mix(7.6, 7, ease(t, 0, 6))], [0, 0, .25]);
    air.position.copy(cam.position); air.quaternion.copy(cam.quaternion);
    for (const [c, cx, cy, tilt, [sx, sy], at] of cards) { const k = ease(t, at, at + .75), i = cards.findIndex((q) => q[0] === c); c.visible = k > 0; c.position.set(mix(sx, cx, k), mix(sy, cy, k), mix(-13, i === 3 ? -9.6 : -10.6, k)); c.rotation.set(mix(-.9, -.06, k), mix(.4, cx * -.03, k), tilt); c.scale.setScalar(mix(.2, 1, k)); }
    return { scene, camera: cam, focus: mix(focus, 10.2, ease(t, 1.4, 2.6)), lens: .09 };
  };
}

/* 2. Meet Dayline. The sun comes up behind a laptop and wakes it. */
function meet() {
  const scene = world('#3b6cff'), cam = lens(30), ball = sun(.55), mac = laptop(pics.today);
  light(scene, { key: [-6, 8, 7],  soft: 1.8, size: 10, at: [0, 1, 0] }); floor(scene, '#2f5cf0');
  const wall = mesh(new THREE.PlaneGeometry(120, 60), matte('#4f7bff'), 0, 20, -9); scene.add(wall);
  mac.position.z = .4; scene.add(mac, ball);
  const cup = mug(C.cream); cup.position.set(-5, 0, .9); cup.rotation.y = 2.5; const bell = dumbbell('#0c1228'); bell.position.set(4.85, 0, 1.9); bell.rotation.y = -.45; scene.add(cup, bell);
  return (t) => {
    const up = ease(t, 0, 1.2);
    const over = clamp((t - .75) / .45), top = 4.43; // up behind the lid, then over and down onto its edge
    if (t < 1.2) { ball.scale.setScalar(1); ball.position.set(mix(1.2, 2.2, up), mix(-1.2, 5.75, ease(t, 0, 1)) - over * over * .3, mix(-4.2, -2.59, over * over)); }
    else ball.rest(2.2, top + bounce(t - 1.2, .32, .16), -2.59, squash(t, 1.36, .12));
    mac.wake(ease(t, .8, 1.5));
    const k = ease(t, 1.7, 4.6), to = lerp3([0, 2.65, -1], [0, 2.72, -1.9], k), focus = look(cam, lerp3([0, 2.8, 15.2], [0, 3.3, 9.1], k), to);
    return { scene, camera: cam, focus, lens: .05 };
  };
}

/* 3. How. Last night becomes today, one hour at a time. The columns are the app's own Energy numbers for the sample day. */
function how() {
  const V = [38, 50, 61, 70, 73, 69, 66, 75, 84, 81, 72, 63, 56, 49, 41, 34, 28], scene = world('#f4e3b5'), cam = lens(30), ball = sun(.4);
  light(scene, { key: [-7, 9, 6],  soft: 1.7, size: 11, at: [0, 1, 0] }); floor(scene, '#ecd59a');
  const wall = mesh(new THREE.PlaneGeometry(120, 60), matte('#fbeac0'), 0, 20, -7); scene.add(wall);
  const X = (i) => (i - 8) * .78, top = (i) => V[i] / 100 * 4.1, tall = 4.4;
  const columns = V.map((v, i) => { const c = block(.62, tall, 1.15, .16, solid(i > 8 ? '#b9ccff' : i === 8 ? C.cobalt : C.blue), X(i), 0, 0); scene.add(c); return c; });
  const tag = (text, x, z, size) => { const w = widthOf(text, 100) + 20, s = sheet(w / 150 * size, 140 / 150 * size, .01, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: drawn(w, 140, (g) => write(g, text, w / 2, 106, 100, '#4a3a0c', { align: 'center' })) })); s.rotation.x = -Math.PI / 2; s.position.set(x, .012, z); s.castShadow = false; scene.add(s); };
  [['6 AM', 0], ['10 AM', 4], ['2 PM', 8], ['6 PM', 12], ['10 PM', 16]].forEach(([s, i]) => tag(s, X(i), 1.35, .62));
  const card = plate(6, 4.05, .14, .22, solid('#0c1228'), lit(pics.energy)); card.add(block(.22, 9, .22, .08, solid('#0c1228'), 0, -4.6, -.32)); scene.add(card, ball);
  const T = (i) => .55 + i * .25;
  return (t) => {
    columns.forEach((c, i) => { const k = ease(t, T(i) - .3, T(i) + .25), soft = ease(t, 2.75 + (i - 9) * .07, 3.5 + (i - 9) * .07); c.position.y = -tall / 2 - .05 + (i > 8 ? soft : k) * (top(i) + .05); });
    // The ball hops from each hour to the next and stops at the highest.
    const n = clamp((t - T(0)) / .25, 0, 8), i = Math.min(7, Math.floor(n)), f = n - i, landed = T(8);
    if (t < T(0)) { const k = clamp((t - .05) / .5); ball.rest(mix(-10, X(0), k), top(0) + 1.5 * 4 * k * (1 - k) * .6, 0); }
    else ball.rest(mix(X(i), X(i + 1), f), mix(top(i), top(i + 1), f) + (n < 8 ? .42 * 4 * f * (1 - f) : 0), 0, n < 8 ? squash(f * .25, 0, .12) : squash(t, landed));
    const rise = ease(t, 3, 3.9); card.position.set(4.7, mix(-4, 5.05, rise), -2.9); card.rotation.set(0, -.16, 0);
    const k = ease(t, 0, 5), focus = look(cam, lerp3([-2.6, 4.7, 17.2], [-.7, 4.5, 17.8], k), [0, 2.2, -.4]);
    return { scene, camera: cam, focus, lens: .06 };
  };
}

/* 4. The answer. The app's own words for the sample day, with the ball as the full stop. */
function answer() {
  const scene = world(C.cobalt), cam = lens(30), ball = sun(.3);
  light(scene, { key: [-6, 9, 8],  soft: 1.7, size: 11, at: [0, 2, 0] }); floor(scene, '#0b37e0');
    const wall = mesh(new THREE.PlaneGeometry(120, 60), matte('#1141f5'), 0, 20, -8); scene.add(wall);
  const white = solid('#ffffff', { roughness: .35 }), a = letters('Good', 2.75, .55, white), b = letters('to go', 2.75, .55, white), gap = .68, full = a.userData.width + gap + b.userData.width + .75;
  const base = 3.75; a.position.set(-full / 2, base, -1.7); b.position.set(-full / 2 + a.userData.width + gap, base, -1.7); scene.add(a, b);
  const ledge = shelf([a, b], -full / 2 - .3, full / 2 + .3, .7, .45, .24, solid('#2a5cff')); ledge.position.set(0, base, -1.7); scene.add(ledge);
  const all = [...a.children, ...b.children];
  const cards = [['readiness', 273 / 377, -3.05], ['session', 368 / 283, .3], ['energy', 559 / 377, 4.75]].slice(0, 2).map(([n, r]) => { const h = 2.45, c = plate(h * r, h, .12, .15, solid('#0c1228'), lit(pics[n])); scene.add(c); c.userData.w = h * r; return c; });
  const span = cards[0].userData.w + .4 + cards[1].userData.w; let left = -span / 2; for (const c of cards) { c.userData.x = left + c.userData.w / 2; left += c.userData.w + .4; }
  scene.add(ball);
  return (t) => {
    all.forEach((m, i) => { const k = ease(t, .05 + i * .06, .75 + i * .06); m.position.y = mix(5.5, 0, k); });
    const drop = t - .85, x = full / 2 - .33; ball.rest(x, base + bounce(drop, 5, .4), -1.7, squash(drop, .4));
    cards.forEach((c, i) => { const k = ease(t, 1.7 + i * .18, 2.5 + i * .18); c.position.set(c.userData.x, mix(-2, 1.28, k), mix(2.2, .3, k)); c.rotation.x = -.13; });
    const k = ease(t, 1.5, 4.5), focus = look(cam, lerp3([0, 4.5, 14.2], [0, 3.6, 15.4], k), lerp3([0, 4.5, -1.7], [0, 3.1, -1.2], k));
    return { scene, camera: cam, focus, lens: .05 };
  };
}

/* 5. Proof. Three real cards, close enough to read, with five more screens behind. Then all of it goes into one Mac. */
function proof() {
  const scene = world(C.night), cam = lens(30), ball = sun(.42), mac = laptop(pics.today);
  light(scene, { key: [-8, 7, 6], sky: .4, soft: 1.6, size: 13, at: [0, 4, 0], shine: .3 }); floor(scene, '#101a3a');
  const wall = mesh(new THREE.PlaneGeometry(120, 60), matte('#0b132c'), 0, 20, -9); scene.add(wall);
  mac.scale.setScalar(.7); mac.position.set(0, 0, 2.6); scene.add(mac, ball);
  const h = 3.2, y = 7.1, z = 1.5, gap = .26, front = [['run', 'Runs', 750 / 448, C.blue], ['night', 'Sleep', 368 / 360, C.cream], ['week', 'Plans', 750 / 640, '#ffffff']];
  let left = -(front.reduce((sum, f) => sum + f[2] * h, 0) + gap * 2) / 2;
  const cards = front.map(([n, word, ratio, color], i) => {
    const w = h * ratio, turn = group(plate(w, h, .12, .17, solid('#1a2546'), lit(pics[n]))), px = Math.round(700 * ratio);
    const back = sheet(w, h, .17, new THREE.MeshPhysicalMaterial({ roughness: .5, map: drawn(px, 700, (g) => { g.fillStyle = color; g.fillRect(0, 0, px, 700); write(g, word, px / 2, 420, 210, color === C.blue ? '#fff' : C.ink, { align: 'center' }); }) }));
    back.rotation.y = Math.PI; back.position.z = -.17; back.castShadow = false; turn.add(back); scene.add(turn);
    const x = left + w / 2; left += w + gap; return { turn, home: [x, y, z], at: .5 + i * .5, leave: i * .12 };
  });
  ['trends', 'calendar', 'training', 'review', 'body'].forEach((n, i) => { const turn = plate(3.1, 3.1 / 1.6, .1, .15, solid('#1a2546'), lit(pics[n])); scene.add(turn); cards.push({ turn, home: [(i - 2) * 3.36, 10.75, -3], leave: .1 + i * .06 }); });
  const top = y + h / 2 + .03, lid = 3.1, gone = 2.7, stops = [[-10.5, 0], ...cards.slice(0, 3).map((c) => [c.home[0], c.at])];
  return (t) => {
    for (const { turn, home, at, leave } of cards) {
      const k = ease(t, gone + leave, gone + leave + .9);
      turn.rotation.y = at === undefined ? 0 : mix(Math.PI, 0, ease(t, at, at + .8));
      turn.position.set(mix(home[0], 0, k), mix(home[1], 1.7, k), mix(home[2], 1.35, k)); turn.scale.setScalar(mix(1, .05, k)); turn.visible = k < .995;
    }
    mac.wake(ease(t, gone + .2, gone + 1));
    // The ball lands on each card and turns it over, then jumps down onto the Mac.
    const last = stops[3], fall = clamp((t - gone) / .9);
    if (t < last[1]) { const i = t < stops[1][1] ? 0 : t < stops[2][1] ? 1 : 2, [a, b] = [stops[i], stops[i + 1]], f = clamp((t - a[1]) / (b[1] - a[1])); ball.rest(mix(a[0], b[0], f), top + 3.4 * f * (1 - f), z, i ? squash(t, a[1], .16) : 0); }
    else if (t < gone) ball.rest(last[0], top, z, squash(t, last[1], .16));
    else ball.rest(mix(last[0], 1.45, fall), mix(top, lid, fall * fall) + 3 * fall * (1 - fall), mix(z, .51, fall), squash(t, gone + .9));
    const k = ease(t, gone, gone + 1.7), focus = look(cam, lerp3([0, 8.05, 16.4], [0, 2.9, 14.2], k), lerp3([0, 8.05, 1.5], [0, 1.75, .8], k));
    return { scene, camera: cam, focus, lens: .07 };
  };
}

/* 6. The ask. Night, one drop, and the name. */
function ask() {
  const scene = world(C.night), cam = lens(28), word = letters('Dayline', 2.6, .42, solid('#f3f5fa', { roughness: .3 })), r = .8, ball = sun(r);
  light(scene, { key: [-6, 7, 7], sky: .36, soft: 1.5, size: 9, at: [0, 1, 0], shine: .3 }); scene.add(mesh(new THREE.PlaneGeometry(80, 60), matte('#0b1330'), 0, 0, -1));
  const gap = .5, full = r * 2 + gap + word.userData.width; word.position.set(-full / 2 + r * 2 + gap, 0, 0); const ledge = shelf([word], -full / 2 - .5, full / 2 + .5, 1, .5, .2, solid('#22387f', { roughness: .6 })); scene.add(word, ball, ledge);
  return (t) => {
    const hit = .95, x = -full / 2 + r; ball.rest(x, bounce(t - .5, 6.5, hit - .5, .2), 0, squash(t, hit));
    word.children.forEach((m, i) => { const k = ease(t, hit + .02 + i * .05, hit + .75 + i * .05); m.position.set(mix(-word.position.x + x, m.userData.x, k), mix(0, 0, k) + 1.2 * Math.sin(Math.PI * k) * (1 - k), 0); m.visible = k > 0; });
    const focus = look(cam, [0, mix(2.3, 1.9, ease(t, 0, 5.5)), 17], [0, .05, 0]);
    return { scene, camera: cam, focus, lens: .04 };
  };
}

/* Titles all sit on the same label, in the same corner. */
const overlay = document.createElement('canvas'); overlay.width = W; overlay.height = H; const pen = overlay.getContext('2d');
const titles = new THREE.CanvasTexture(overlay);
function label(text, k, x = 80, y = H - 80) { if (k <= 0) return; const w = widthOf(text, 44) + 56, h = 84; pen.globalAlpha = k; pen.fillStyle = '#05070f'; pen.beginPath(); pen.roundRect(x, y - h, w, h, 20); pen.fill(); write(pen, text, x + 28, y - 27, 44, '#ffffff'); pen.globalAlpha = 1; }
const show = (t, a, b) => ease(t, a, a + .5) * (1 - ease(t, b - .25, b));

export const SCENES = [
  { at: 0, end: 6, make: problem, title: (t) => label('Three places. One question.', show(t, 1.3, 6.4)) },
  { at: 6, end: 11, make: meet, title: () => {} },
  { at: 11, end: 16, make: how, title: (t) => label('Last night, then today', show(t, .5, 5.4)) },
  { at: 16, end: 20.5, make: answer, title: () => {} },
  { at: 20.5, end: 25.5, make: proof, title: (t) => label('Kept on your Mac', show(t, 3.4, 5.4)) },
  { at: 25.5, end: 31, make: ask, title: (t) => { const k = ease(t, 2, 2.7), q = ease(t, 2.7, 3.4); pen.globalAlpha = k; write(pen, 'See your day. Keep your data.', W / 2, 800, 62, '#f3f5fa', { align: 'center' }); pen.globalAlpha = q; write(pen, 'inertiaprojects.com/dayline', W / 2, 884, 40, C.cream, { align: 'center', weight: 500 }); pen.globalAlpha = 1; } },
];
const made = new Map();
window.draw = (t, samples = 32) => {
  const s = SCENES.findLast((q) => t >= q.at) ?? SCENES[0]; if (!made.has(s)) made.set(s, s.make());
  pen.clearRect(0, 0, W, H); s.title(t - s.at); titles.needsUpdate = true;
  const began = performance.now(); frame(made.get(s), t - s.at, samples, titles); return performance.now() - began;
};
window.ready = true;
