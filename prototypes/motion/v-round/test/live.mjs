// Films in real time what the browser really paints, with the time it was painted at. For the first load, and for seeing whether frames are missing.
// usage: node test/live.mjs <name> [load | tap:<part>] [--start '#/x'] [--w --h] [--until 2500 --step 100 --cols 8 --scale .5] [--cpu 4] [--net 1.6 (Mbit/s, with 150 ms of delay)] [--tap 300:boutique] [--from 0] [--host]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium, URL as given, host, opt } from './lib.mjs';
const URL = process.argv.includes('--host') ? await host(given) : given;
const [name, scene = 'load'] = process.argv.slice(2), w = +opt('w', 390), h = +opt('h', 844), until = +opt('until', 2500), step = +opt('step', 100);
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 55000 * (process.env.LONG ?? 1)).unref();
const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 900, hasTouch: w < 900 }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), got = [], errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
if (+opt('net', 0)) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: opt('net') * 125000, uploadThroughput: 93750 }); }
if (+opt('cpu', 1) > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 1) });
cdp.on('Page.screencastFrame', (f) => { got.push([f.metadata.timestamp * 1000, f.data]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
const touch = async (part) => { const p = await page.evaluate((s) => { const r = document.querySelector(`[data-page]:not([hidden]) .pn-dot[data-s="${s}"]`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2 + 6]; }, part); const t = Date.now(); await Promise.all([cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p[0], y: p[1] }] }), new Promise((ok) => setTimeout(ok, 60)).then(() => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }))]); return t + 60; };
let t0;
if (scene === 'load') { await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 }); t0 = Date.now(); page.goto(URL + opt('start', '')).catch(() => {}); if (opt('tap', '')) { const [ms, part] = opt('tap').split(':'); await new Promise((ok) => setTimeout(ok, +ms)); await touch(part); } }
else { await page.addInitScript(() => { sessionStorage.visit = 1; }); await page.goto(URL + opt('start', '')); await page.waitForTimeout(1500); await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 }); await page.waitForTimeout(200); t0 = await touch(scene.split(':')[1]); }
await new Promise((ok) => setTimeout(ok, until + 200)); await cdp.send('Page.stopScreencast'); await b.close();
const seen = got.map(([t, d]) => [t - t0, d]).filter(([t]) => t > -50 && t < until + 100), pick = []; for (let t = +opt('from', 0); t <= until; t += step) { const f = seen.filter((x) => x[0] <= t + 4).at(-1); if (f) pick.push([t, f]); }
const dir = fs.mkdtempSync('film/live-'); const files = pick.map(([t, f], i) => { const p = `${dir}/${i}.jpg`; fs.writeFileSync(p, Buffer.from(f[1], 'base64')); return [t, p]; });
const gaps = seen.slice(1).map((f, i) => f[0] - seen[i][0]).filter((g) => g < 400);
execFileSync('python3', ['-c', `
import sys, json
from PIL import Image, ImageDraw, ImageFont
shots, cols, s, out = json.loads(sys.argv[1]), int(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
ims = [(t, Image.open(f).convert('RGB')) for t, f in shots]; w, h = int(${w} * s), int(${h} * s); rows = -(-len(ims) // cols)
sheet = Image.new('RGB', (cols * (w + 6) + 6, rows * (h + 24) + 6), (90, 90, 90)); d = ImageDraw.Draw(sheet); font = ImageFont.load_default(size=13)
for i, (t, im) in enumerate(ims):
    x, y = 6 + (i % cols) * (w + 6), 6 + (i // cols) * (h + 24); d.text((x + 2, y), f'{t:g} ms', fill=(255, 255, 255), font=font); sheet.paste(im.resize((w, h), Image.LANCZOS), (x, y + 18))
sheet.save(out)
`, JSON.stringify(files), String(opt('cols', 8)), String(opt('scale', 0.5)), `film/${name}.png`]); fs.rmSync(dir, { recursive: true });
console.log(`film/${name}.png`, seen.length, 'frames painted; the longest wait between two', Math.round(Math.max(...gaps)), 'ms;', errors.length ? 'ERRORS ' + errors.join(' | ') : 'no errors'); process.exit(0);
