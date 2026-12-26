// A quick look at many moments: the page runs on the stopped clock of film.mjs, but no picture is taken of the screen. At each moment the ground, the gold, the stones and the
// light page are laid over one another on one large canvas in the page itself. No words. Several times quicker than a film, and as exact for everything that is not a word.
//   node tools/sketch.mjs <address> <scene[+scene...]> <out.png> [--step 50] [--from 0] [--until 1100] [--at 100,200,300] [--crop x,y,w,h] [--zoom 1] [--cols 11] [--w 390] [--h 844] [--then "250 tap:heritage"]
//   scenes: tap:<part>  hold:<part>  back:<part>  load
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
import { sheet } from './sheet.mjs';
const { chromium } = createRequire('/home/user/kirthi_new/')('playwright');
const [url, scenes, out, ...rest] = process.argv.slice(2), opt = (n, d) => { const i = rest.indexOf('--' + n); return i < 0 ? d : rest[i + 1] === undefined || rest[i + 1].startsWith('--') ? true : rest[i + 1]; };
const w = +opt('w', 390), h = +opt('h', 844), touch = w < 900, step = +opt('step', 50), until = +opt('until', 1100), from = +opt('from', 0), zoom = +opt('zoom', 1), crop = opt('crop', w < 900 ? `0,${Math.round(h * 0.135)},${w},${Math.round(h * 0.55)}` : `${w * 0.5},120,${w * 0.5},${h - 120}`).split(',').map(Number);
const later = rest.flatMap((x, i) => (x === '--then' ? [[+rest[i + 1].split(' ')[0], rest[i + 1].split(' ').slice(1).join(' ')]] : [])).sort((a, b) => a[0] - b[0]);
const times = opt('at', '') ? opt('at').split(',').map(Number) : []; if (!times.length) for (let t = from; t <= until + 1e-6; t += step) times.push(t);
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, +opt('limit', 170) * 1000).unref();
const film = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '../film.mjs'), 'utf8'), a0 = film.indexOf('const clock = (at) => {'), a1 = film.indexOf('\n};\n', a0) + 3;
const clock = film.slice(a0, a1).replace('const clock = ', '').replace(/;\s*$/, '').replace('painted: async', `
    async to(ms, draw) {      // the same as on(), but in the last frame draw() is called before the browser has shown it: the stones are still in their canvas then
      const end = T + ms;
      do {
        T = Math.min(end, T + 1000 / 60); if (end - T < 3) T = end;
        for (const a of document.getAnimations()) if (!held.has(a) && (a instanceof CSSTransition || a instanceof CSSAnimation) && isFinite(a.effect.getComputedTiming().endTime)) hold(a);
        for (const [i, [t, f]] of [...timers].sort((a, b) => a[1][0] - b[1][0])) if (t <= T && timers.delete(i)) f();
        for (const show of [...runs]) show();
        window.__film.frame(); if (T >= end - 1e-6) draw?.();
        await passed();
      } while (T < end - 1e-6);
    },
    painted: async`);
const b = await chromium.launch({ ignoreDefaultArgs: touch ? [] : ['--hide-scrollbars'] }), errors = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms)), rows = [];
const place = { boutique: [438, 885], custom: [740, 960], brides: [440, 452], methodology: [775, 357], heritage: [102, 535], maison: [450, 112], journal: [567, 735], home: [440, 452] };
const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, deviceScaleFactor: +opt('dpr', 2) });
await ctx.addInitScript({ content: `(${clock})(${scenes === 'load'})` });
if (scenes !== 'load') await ctx.addInitScript(() => { try { sessionStorage.visit = 1; } catch { /* not allowed */ } });
await ctx.addInitScript(sheet);
for (const scene of scenes.split('+')) {
  const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p), [kind, arg] = scene.split(':'); p.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 300)));
  const finger = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  const part = (s) => p.evaluate(([x, y, up]) => { const r = document.querySelector('.ground > .picture').getBoundingClientRect(); return [r.left + (x * r.width) / 900, r.top + (y * r.width) / 900 + up]; }, [...place[s], touch ? 6 : 0]);
  const act = async (what) => {
    const [k, a] = what.split(':');
    if (k === 'tap') { const at = await part(a); if (touch) { await finger('touchStart', at); await p.evaluate(() => window.__film.to(90)); await finger('touchEnd'); } else { await p.mouse.move(at[0] + 1, at[1]); await p.evaluate(() => window.__film.to(90)); await p.mouse.down(); await p.mouse.up(); } }
    else if (k === 'hold') await finger('touchStart', await part(a));
    else if (k === 'off') await finger('touchCancel');
    else if (k === 'back') p.evaluate(() => history.back()).catch(() => {});
    else if (k === 'js') await p.evaluate(a);
    await sleep(40);
  };
  await p.goto(url); await p.bringToFront();
  if (kind === 'load') { await p.evaluate(() => document.fonts.ready); for (let i = 0; i < 300 && !(await p.evaluate(() => window.__stones !== undefined)); i++) { await p.evaluate(() => window.__film.to(17)); await sleep(50); } }
  else { await p.waitForFunction(() => window.__stones !== undefined, null, { timeout: 30000 }); await sleep(300); await p.evaluate(() => window.__film.stop()); if (kind === 'back') { await act('tap:' + arg); await p.evaluate(() => window.__film.to(1500)); } }
  await p.evaluate((o) => window.__sheet.begin(o), { crop, zoom, cols: +opt('cols', 11), count: times.length });
  if (kind !== 'load') await act(kind === 'back' ? 'back' : scene);
  let T = 0; const more = later.map((l) => [...l]);
  for (const t of times) {
    while (more.length && more[0][0] <= t) { const [ms, what] = more.shift(); if (ms > T) await p.evaluate((d) => window.__film.to(d), ms - T); T = Math.max(T, ms); await act(what); }
    await p.evaluate(([d, says]) => window.__film.to(d, () => window.__sheet.cell(says)), [Math.max(0, t - T), `${arg ?? kind} ${Math.round(t)}`]); T = t;
  }
  rows.push(Buffer.from(await p.evaluate(() => window.__sheet.end()), 'base64')); await p.close();
}
await b.close();
if (rows.length === 1) fs.writeFileSync(out, rows[0]);
else { const { execFileSync } = await import('node:child_process'); const files = rows.map((r, i) => { const f = `${out}.${i}.png`; fs.writeFileSync(f, r); return f; }); execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
ims = [Image.open(f).convert('RGB') for f in sys.argv[2:]]; s = Image.new('RGB', (max(i.width for i in ims), sum(i.height for i in ims))); y = 0
for i in ims: s.paste(i, (0, y)); y += i.height
s.save(sys.argv[1])`, out, ...files]); files.forEach((f) => fs.unlinkSync(f)); }
console.log(out, times.length, 'moments', errors.length ? 'ERRORS ' + errors.join(' | ') : 'no errors'); process.exit(0);
