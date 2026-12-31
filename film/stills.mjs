// Takes single frames: node stills.mjs OUT SAMPLES time time ...   Several browsers share the work.
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, samples, ...times] = process.argv.slice(2), root = new URL('.', import.meta.url), kinds = { html: 'text/html', js: 'text/javascript', json: 'application/json', webp: 'image/webp', woff2: 'font/woff2' };
mkdirSync(out, { recursive: true });
const server = createServer((q, r) => { try { const body = readFileSync(new URL(`.${q.url}`, root)); r.writeHead(200, { 'content-type': kinds[q.url.split('.').pop()] ?? 'text/plain' }); r.end(body); } catch { r.writeHead(404); r.end(); } }).listen(0, '127.0.0.1');
const port = await new Promise((ok) => server.on('listening', () => ok(server.address().port)));
const queue = times.map(Number), browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await Promise.all(Array.from({ length: Math.min(2, queue.length) }, async () => {
  const page = await browser.newPage(); page.on('console', (m) => /error|warn/.test(m.type()) && !/GPU stall/.test(m.text()) && console.log(m.text().slice(0, 400))); page.on('pageerror', (e) => console.log(e.message));
  await page.goto(`http://127.0.0.1:${port}/src/film.html`); await page.waitForFunction(() => window.ready, null, { timeout: 30000 });
  for (let t; (t = queue.shift()) !== undefined;) {
    const { took, url } = await page.evaluate(([t, n]) => { const took = window.draw(t, n); return { took, url: document.getElementById('c').toDataURL('image/png') }; }, [t, +samples]);
    writeFileSync(`${out}/${t.toFixed(2).padStart(5, '0')}.png`, Buffer.from(url.split(',')[1], 'base64')); console.log(t, `${Math.round(took)} ms`);
  }
}));
await browser.close(); server.close();
