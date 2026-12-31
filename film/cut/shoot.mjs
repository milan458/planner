// Add TALL=1 in front for the phone version.
// Single frames:  node cut/shoot.mjs OUT time time …      The whole film, silent:  node cut/shoot.mjs OUT.mp4
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, ...times] = process.argv.slice(2), root = new URL('..', import.meta.url), kinds = { html: 'text/html', js: 'text/javascript', webp: 'image/webp', woff2: 'font/woff2' };
const server = createServer((q, r) => { try { const body = readFileSync(new URL(`.${q.url.split('?')[0]}`, root)); r.writeHead(200, { 'content-type': kinds[q.url.split('?')[0].split('.').pop()] ?? 'text/plain' }); r.end(body); } catch { r.writeHead(404); r.end(); } }).listen(0, '127.0.0.1');
await new Promise((ok) => server.on('listening', ok));
const browser = await chromium.launch(), film = out.endsWith('.mp4'), hands = film ? 4 : Math.min(3, times.length);
const pages = await Promise.all(Array.from({ length: hands }, async () => { const p = await browser.newPage(); p.on('pageerror', (e) => console.log(e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text())); await p.goto(`http://127.0.0.1:${server.address().port}/cut/cut.html${process.env.TALL ? '?tall' : ''}`); await p.waitForFunction(() => window.ready, null, { timeout: 60000 }); return p; }));
const take = (p, t, kind) => p.evaluate(([t, kind]) => { window.draw(t); return document.getElementById('c').toDataURL(...kind).split(',')[1]; }, [t, kind]).then((b) => Buffer.from(b, 'base64'));
if (film) {
  const count = Math.round((await pages[0].evaluate(() => window.length31)) * 30), done = new Map(); let next = 0, write = 0;
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-r', '30', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  // Four pages draw; only this one loop writes, so frames always go in once and in order.
  const drawing = Promise.all(pages.map(async (p) => { for (let i; (i = next++) < count;) { while (i > write + 24) await new Promise((ok) => setTimeout(ok, 20)); done.set(i, await take(p, i / 30, ['image/jpeg', 0.96])); } }));
  while (write < count) { if (!done.has(write)) { await Promise.race([drawing.then(() => new Promise((ok) => setTimeout(ok, 5))), new Promise((ok) => setTimeout(ok, 5))]); continue; } if (!ff.stdin.write(done.get(write))) await new Promise((ok) => ff.stdin.once('drain', ok)); done.delete(write++); }
  await drawing;
  ff.stdin.end(); await new Promise((ok) => ff.on('close', ok)); console.log(`${count} frames`);
} else { mkdirSync(out, { recursive: true }); const queue = times.map(Number); await Promise.all(pages.map(async (p) => { for (let t; (t = queue.shift()) !== undefined;) writeFileSync(`${out}/${t.toFixed(2).padStart(5, '0')}.png`, await take(p, t, ['image/png'])); })); }
await browser.close(); server.close();
