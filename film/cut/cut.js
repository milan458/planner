// The Dayline film: real photographs of places (made with AI) and real app screens, cut together with fast slides.
// window.draw(seconds) paints one frame. Every move uses the same easing.
// cut.html is the wide film. cut.html?tall is the same film framed for a phone, 1080 × 1920.
const tall = location.search === '?tall', W = tall ? 1080 : 1920, H = tall ? 1920 : 1080, canvas = Object.assign(document.getElementById('c'), { width: W, height: H }), out = canvas.getContext('2d', { alpha: false });
const clamp = (v) => Math.min(1, Math.max(0, v)), ease = (k) => 1 - (1 - clamp(k)) ** 4, both = (k) => (clamp(k) < 0.5 ? 8 * clamp(k) ** 4 : 1 - 8 * (1 - clamp(k)) ** 4), mix = (a, b, k) => a + (b - a) * k;

const files = { watch: 'plates/watch', shoes: 'plates/shoes', window: 'plates/window', run: 'plates/run', home: 'plates/home', end: 'plates/end', today: 'screens/today', blank: 'screens/today-blank', routes: 'screens/routes', sleep: 'screens/sleep', plan: 'screens/plan' };
const pics = Object.fromEntries(await Promise.all(Object.entries(files).map(async ([k, f]) => [k, await createImageBitmap(await (await fetch(`${f}.webp`)).blob())])));

// A view is [centre x, centre y, width]. Photos are measured on a 1920 page, app screens on their own 1440 page.
const page = { today: 1440, blank: 1440, routes: 1440, sleep: 1440, plan: 1440 };
const shot = (g, name, [x, y, w]) => {
  const pic = pics[name], of = page[name] ?? 1920, s = W / w, h = (of * pic.height) / pic.width;
  g.drawImage(pic, W / 2 - x * s, H / 2 - y * s, of * s, h * s);
};
const between = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), a[2] * (b[2] / a[2]) ** k];
const drift = (name, a, b) => (g, t, d) => shot(g, name, between(a, b, t / d));

function round(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function piece(g, name, [x, y, w, h], X, Y, width, r) {
  const pic = pics[name], k = pic.width / page[name], s = width / w;
  g.save(); g.shadowColor = 'rgba(4,8,24,.55)'; g.shadowBlur = 90; g.shadowOffsetY = 34; g.fillStyle = '#070c1c'; round(g, X, Y, width, h * s, r * s); g.fill(); g.restore();
  g.save(); round(g, X, Y, width, h * s, r * s); g.clip(); g.drawImage(pic, x * k, y * k, w * k, h * k, X, Y, width, h * s); g.restore();
}

const scenes = [
  { from: 0, say: 'Your watch knows how you slept', paint: drift('watch', [990, 560, 1860], [1090, 575, 1560]) },
  { from: 2.5, say: 'Your training plan doesn’t', paint: drift('shoes', [880, 520, 1700], [790, 500, 1440]) },
  { from: 5, say: 'This is Dayline', until: 6.5, paint: (g, t, d) => shot(g, 'window', between(between([960, 540, 1910], [960, 540, 1780], t / d), [960, 541, 745], both((t - 1.4) / 1.6))) },
  { from: 9, say: 'Last night’s sleep', paint: drift('today', [841, 724, 640], [841, 722, 590]) },
  { from: 11, say: 'Today’s energy', paint: (g, t, d) => {
    const v = between([841, 404, 810], [841, 399, 775], t / d), s = W / v[2], x = mix(575, 1125, both((t - 0.25) / 1.7));
    shot(g, 'blank', v); g.save(); g.beginPath(); g.rect(0, 0, W / 2 + (x - v[0]) * s, H); g.clip(); shot(g, 'today', v); g.restore();
  } },
  { from: 13, paint: drift('today', [566, 266, 720], [556, 266, 680]) },
  { from: 15, say: 'So you know how hard to go', paint: (g, t, d) => {
    shot(g, 'run', between([950, 545, 1880], [885, 582, 1760], t / d)); const k = ease((t - 0.35) / 0.7);
    g.globalAlpha = k; piece(g, 'today', [275, 585.8, 368, 282.8], mix(20, 120, k), 236 - t * 4, 720, 22); g.globalAlpha = 1;
  } },
  { from: 18, say: 'Runs', paint: drift('routes', [650, 372, 800], [650, 362, 700]) },
  { from: 19.5, say: 'Sleep', paint: drift('sleep', [650, 328, 800], [650, 322, 730]) },
  { from: 21, say: 'Plans', paint: drift('plan', [650, 318, 752], [650, 317, 735]) },
  { from: 22.5, say: 'All on your own Mac', paint: drift('home', [960, 560, 1500], [960, 540, 1880]) },
  { from: 25.5, paint: (g, t, d) => {
    shot(g, 'end', tall ? between([960, 540, 580], [960, 540, 604], ease(t / d)) : between([960, 497, 1750], [960, 507, 1800], ease(t / d))); const m = tall ? 0.76 : 1, low = tall ? 230 : 0;
    const rise = (at) => ease((t - at) / 0.8); g.textBaseline = 'alphabetic';
    let k = rise(0.62); g.globalAlpha = k; g.font = `700 ${228 * m}px Tight`; g.letterSpacing = `${-9 * m}px`; const w = g.measureText('Dayline').width, r = 66 * m, x = (W - (w + 2 * r + 44 * m)) / 2, y = 400 + low + (1 - k) * 40;
    g.save(); g.shadowColor = 'rgba(255,226,160,.75)'; g.shadowBlur = 90; const sun = g.createRadialGradient(x + r - 18, y - 102 * m, 6, x + r, y - 82 * m, r * 1.15); sun.addColorStop(0, '#fff8e2'); sun.addColorStop(1, '#f3dd9f'); g.fillStyle = sun; g.beginPath(); g.arc(x + r, y - 82 * m, r, 0, 7); g.fill(); g.restore();
    g.fillStyle = '#fff'; g.fillText('Dayline', x + 2 * r + 44 * m, y); g.textAlign = 'center';
    k = rise(2.35); g.globalAlpha = k; g.font = '600 62px Tight'; g.letterSpacing = '-1.2px'; g.fillText('See your day. Keep your data.', W / 2, 524 + low + (1 - k) * 26);
    k = rise(3.35); g.globalAlpha = k; g.font = '500 40px Inter'; g.letterSpacing = '-.4px'; g.fillStyle = '#f7e6b5'; g.fillText('inertiaprojects.com/dayline', W / 2, 606 + low + (1 - k) * 20);
    k = rise(1.1); g.globalAlpha = k * 0.72; g.font = '400 24px Inter'; g.letterSpacing = '0px'; g.fillStyle = '#fff'; if (tall) { g.globalAlpha = k * 0.9; g.font = '400 27px Inter'; g.fillText('Real Dayline screens with sample data.', W / 2, 1500); g.fillText('Scenes, voice and music made with AI.', W / 2, 1540); } else g.fillText('Real Dayline screens with sample data. Scenes, voice and music made with AI.', W / 2, 1022);
    g.globalAlpha = 1; g.textAlign = 'left';
  } },
];
if (tall) {
  // On a phone each app card is shown on its own, large, in front of a soft copy of the photograph it belongs to.
  const soft = {}; for (const name of ['watch', 'window', 'run', 'shoes', 'home']) { const c = new OffscreenCanvas(270, 480), g = c.getContext('2d'); g.filter = 'blur(9px) brightness(.62)'; const h = 560, w = (h * 16) / 9; g.drawImage(pics[name], { watch: -560, window: -330, run: -520, shoes: -250, home: -360 }[name], -40, w, h); soft[name] = c; }
  const behind = (g, name, k) => { const s = 1.06 + 0.06 * k; g.drawImage(soft[name], (W - W * s) / 2, (H - H * s) / 2, W * s, H * s); };
  const card = (name, of, box, width) => (g, t, d) => { behind(g, name, t / d); const w = width * (1 + (0.035 * t) / d), h = (w * box[3]) / box[2]; piece(g, of, box, (W - w) / 2, 790 - h / 2, w, 22); };
  // A photograph too short for the frame carries on above as its own reflection, and its table carries on below.
  const long = (g, name, [x, y, w]) => { const s = W / w, top = H / 2 - y * s, low = top + 1080 * s, pic = pics[name], k = pic.width / 1920; shot(g, name, [x, y, w]);
    if (top > 0) { g.save(); g.beginPath(); g.rect(0, 0, W, top + 1); g.clip(); g.translate(0, 2 * top); g.scale(1, -1); shot(g, name, [x, y, w]); g.restore(); }
    if (low < H) g.drawImage(pic, (x - w / 2) * k, 1040 * k, w * k, 39 * k, 0, low - 40 * s, W, H - low + 40 * s); };
  const energy = [562, 196, 559, 375];
  const paints = [
    drift('watch', [1290, 540, 606], [1310, 560, 540]), drift('shoes', [545, 540, 606], [550, 540, 596]),
    (g, t, d) => long(g, 'window', between(between([960, 530, 880], [960, 500, 845], t / d), [960, 451, 745], both((t - 1.4) / 1.6))),
    card('watch', 'today', [657, 586, 368, 282.5], 980),
    (g, t, d) => { card('window', 'blank', energy, 980)(g, t, d); const w = 980 * (1 + (0.035 * t) / d), x = (W - w) / 2 + ((mix(575, 1125, both((t - 0.25) / 1.7)) - 562) * w) / 559; g.save(); g.beginPath(); g.rect(0, 0, x, H); g.clip(); card('window', 'today', energy, 980)(g, t, d); g.restore(); },
    card('window', 'today', [275, 196, 273, 375], 720),
    (g, t, d) => { shot(g, 'run', between([1215, 540, 606], [1235, 550, 580], t / d)); const k = ease((t - 0.35) / 0.7); g.globalAlpha = k; piece(g, 'today', [275, 585.8, 368, 282.8], mix(0, 60, k), 800 - t * 4, 620, 22); g.globalAlpha = 1; },
    card('run', 'routes', [530, 178, 478, 349], 990), card('watch', 'sleep', [275, 126, 749, 358], 990), card('shoes', 'plan', [276, 130, 748, 641], 990),
    (g, t, d) => long(g, 'home', between([960, 470, 800], [960, 520, 860], t / d)),
  ];
  paints.forEach((paint, i) => { scenes[i].paint = paint; }); scenes[5].say = 'Good to go';
}
export const length = 31.5;
scenes.forEach((s, i) => { s.to = scenes[i + 1]?.from ?? length; });

// A slide lasts 0.4 s around each cut. Directions alternate, with a slight turn, like a camera flicked to the next thing.
const last = scenes.length - 1, SLIDE = 0.2, ways = [[-1, 0, 2], [0, -1, -3], [-1, 0, 2], [0, -1, 3], [-1, 0, -2], [1, 0, 3], [0, -1, -2], [-1, 0, 2], [-1, 0, -2], [0, -1, 3], [0, 1, 0]];
function placed(g, scene, t, dx, dy, turn, zoom) {
  g.save(); g.translate(W / 2 + dx * W * 1.02, H / 2 + dy * H * 1.02); g.rotate((turn * Math.PI) / 180); g.scale(zoom, zoom); g.translate(-W / 2, -H / 2);
  g.beginPath(); g.rect(0, 0, W, H); g.clip(); scene.paint(g, Math.max(0, t - scene.from + SLIDE), scene.to - scene.from + 2 * SLIDE); g.restore();
}
function picture(g, t) {
  const soft = (t - scenes[last].from + 0.4) / 0.8; // the lake comes in as a slow dissolve, in the quiet moment before the name
  if (soft > 0 && soft < 1) { placed(g, scenes[last - 1], t, 0, 0, 0, 1); g.globalAlpha = soft * soft * (3 - 2 * soft); placed(g, scenes[last], t, 0, 0, 0, 1); g.globalAlpha = 1; return; }
  const cut = scenes.findIndex((s, i) => i && i < last && Math.abs(t - s.from) < SLIDE);
  if (cut < 0) return placed(g, scenes.findLast((s) => t >= s.from), t, 0, 0, 0, 1);
  const k = both((t - scenes[cut].from + SLIDE) / (2 * SLIDE)), [x, y, r] = ways[cut - 1], big = 1 + 0.16 * Math.sin(k * Math.PI);
  g.fillStyle = '#0a1022'; g.fillRect(0, 0, W, H);
  placed(g, scenes[cut - 1], t, x * k, y * k, r * k, big); placed(g, scenes[cut], t, -x * (1 - k), -y * (1 - k), -r * (1 - k), big);
}
function label(g, t) {
  for (const s of scenes) {
    if (!s.say) continue; const a = s.from + 0.08, b = (s.until ?? s.to) - 0.1; if (t < a || t > b) continue;
    const k = Math.min(ease((t - a) / 0.4), 1 - clamp((t - b + 0.14) / 0.14)); g.save(); g.globalAlpha = k; g.font = '650 58px Tight'; g.letterSpacing = '-1.2px';
    const w = g.measureText(s.say).width + 72, y = (tall ? 1400 : 922) + (1 - k) * 22; g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 44; g.shadowOffsetY = 14; g.fillStyle = '#fbf0cd'; round(g, (W - w) / 2, y, w, 98, 22); g.fill();
    g.shadowColor = 'transparent'; g.fillStyle = '#14172a'; g.textBaseline = 'middle'; g.fillText(s.say, (W - w) / 2 + 36, y + 52); g.restore();
  }
}
window.draw = (t) => {
  const moving = scenes.some((s, i) => i && i < last && Math.abs(t - s.from) < SLIDE + 0.02), n = moving ? 56 : 1; out.imageSmoothingQuality = 'high';
  for (let i = 0; i < n; i++) { out.save(); out.globalAlpha = 1; if (n > 1) { layer.g.globalAlpha = 1; picture(layer.g, t + ((i + 0.5) / n - 0.5) * 0.026); out.globalAlpha = 1 / (i + 1); out.drawImage(layer.c, 0, 0); } else picture(out, t); out.restore(); }
  label(out, t);
};
const layer = { c: new OffscreenCanvas(W, H) }; layer.g = layer.c.getContext('2d', { alpha: false }); layer.g.imageSmoothingQuality = 'high';
await Promise.all(['700 228px Tight', '650 58px Tight', '500 40px Inter', '400 24px Inter'].map((f) => document.fonts.load(f))); window.length31 = length; window.ready = true;
