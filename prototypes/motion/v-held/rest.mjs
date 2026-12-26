// The pages at rest, side by side: home and the seven parts as they stand when everything has come to rest. They are opened one after the other from home by touch, as a visitor does.
//   node rest.mjs <address of the page> <out> [--w 390] [--h 844] [--dpr 2] [--cols 8] [--scale 0.5] [--pages home,boutique,...] [--direct: by address instead of by touch] [--crop x,y,w,h] [--reduced] [--text 2: the text alone that much larger, as a phone's own text size does it; phones only]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire('/home/user/kirthi_new/')('playwright');
const [url, out, ...rest] = process.argv.slice(2), opt = (n, d) => { const i = rest.indexOf('--' + n); return i < 0 ? d : rest[i + 1] === undefined || rest[i + 1].startsWith('--') ? true : rest[i + 1]; };
const w = +opt('w', 390), h = +opt('h', 844), touch = w < 900, crop = opt('crop', '') ? opt('crop').split(',').map(Number) : null, dir = `${out}-frames`, shots = [], errors = [];
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 58000).unref(); fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ ignoreDefaultArgs: touch ? [] : ['--hide-scrollbars'] }), c = await b.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, deviceScaleFactor: +opt('dpr', 2), reducedMotion: opt('reduced', false) ? 'reduce' : 'no-preference' }), p = await c.newPage();
p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => m.type() === 'error' && errors.push(m.text())); await p.addInitScript(() => { sessionStorage.visit = 1; });
if (opt('text', 0)) await p.addInitScript((t) => document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = `html { -webkit-text-size-adjust: ${t}% !important; text-size-adjust: ${t}% !important }`; document.head.append(s); }), 100 * opt('text'));
await p.goto(url); await p.waitForFunction(() => window.__stones !== undefined); await p.waitForTimeout(500);
for (const page of opt('pages', 'home,boutique,custom,brides,methodology,heritage,maison,journal').split(',')) {
  const dot = p.locator(`[data-page="home"] .pn-dot[data-s="${page}"]`);
  if (page !== 'home') { if (opt('direct', false) || !(await dot.count())) await p.evaluate((n) => { location.hash = '#/' + n; }, page); else await p.evaluate((s) => { const el = document.querySelector(`.pn-dot[data-s="${s}"]`), r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: r.left + 24, clientY: r.top + 24 })); }, page); }
  await p.waitForTimeout(page === 'home' ? 100 : 1900);
  const f = `${dir}/${page}.png`; await p.screenshot({ path: f, ...(crop && { clip: { x: crop[0], y: crop[1], width: crop[2], height: crop[3] } }) }); shots.push([page, f]);
  if (page !== 'home') { await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForTimeout(150); }
}
await b.close();
execFileSync('python3', ['-I', '-c', `
import sys, json
from PIL import Image, ImageDraw, ImageFont
shots, cols, s, out = json.loads(sys.argv[1]), int(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
ims = [(t, Image.open(f).convert('RGB')) for t, f in shots]; w, h = int(ims[0][1].width * s), int(ims[0][1].height * s); rows = -(-len(ims) // cols)
sheet = Image.new('RGB', (cols * (w + 8) + 8, rows * (h + 26) + 8), (90, 90, 90)); d = ImageDraw.Draw(sheet); font = ImageFont.load_default(size=14)
for i, (t, im) in enumerate(ims):
    x, y = 8 + (i % cols) * (w + 8), 8 + (i // cols) * (h + 26); d.text((x + 2, y), t, fill=(255, 255, 255), font=font); sheet.paste(im.resize((w, h), Image.LANCZOS) if s != 1 else im, (x, y + 18))
sheet.save(out)
`, JSON.stringify(shots), String(opt('cols', 8)), String(opt('scale', 0.5)), out + '.png']);
fs.rmSync(dir, { recursive: true }); console.log(`${out}.png`, shots.length, 'pages', errors.length ? 'ERRORS ' + errors.slice(0, 3).join(' | ') : 'no errors'); process.exit(0);
