// Films a page change on a clock that stands still between the pictures: every animation, the stones and the gold read the same made-up time, so each picture is exactly
// the moment it says, however slow this machine is. The touches are real ones, sent through the browser.
// usage: URL=http://localhost:4313/plain.html node test/strip.mjs <name> <what> [<ms>:<what> ...] [--start '#/boutique'] [--scroll 0|end] [--w 390 --h 844 --dpr 1] [--step 50 --until 600] [--cols 8 --scale .5] [--crop x,y,w,h] [--reduced]
//   what: tap:<part>  hold:<part>  lift  on:<css>  click:<part>  logo  foot  back  menu  js:<code>     time 0 is the moment the finger lifts (or lands, for hold)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium, phone, opt } from './lib.mjs';
const args = process.argv.slice(2), plain = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1]?.startsWith('--') && args[i - 1] !== '--reduced')), [name, first, ...more] = plain;
const w = +opt('w', 390), h = +opt('h', 844), step = +opt('step', 50), until = +opt('until', 600), crop = opt('crop', '') ? opt('crop').split(',').map(Number) : null;
const todo = [[0, first], ...more.map((m) => [+m.split(':')[0], m.split(':').slice(1).join(':')])];
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 110000 * (process.env.LONG ?? 1)).unref();
const clock = () => {
  const made = [], T = (window.__T = { on: false, now: 0, all: made }), real = Element.prototype.animate, rnow = performance.now.bind(performance), tl = document.timeline;
  performance.now = () => (T.on ? T.now : rnow());
  const own = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp').get; Object.defineProperty(Event.prototype, 'timeStamp', { get() { return T.on ? T.now : own.call(this); } });
  Object.defineProperty(document, 'timeline', { get: () => (T.on ? { get currentTime() { return T.now; } } : tl) });
  const frame = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => frame((t) => f(T.on ? T.now : t));
  Element.prototype.animate = function (...x) {
    const a = real.apply(this, x); if (!T.on) return a;
    let t0 = T.now, state = 'running', done, broken; const d = a.effect.getComputedTiming(), end = d.endTime, f = new Promise((ok, no) => { done = ok; broken = no; }); f.catch(() => {});
    const cancel = a.cancel.bind(a), pause = a.pause.bind(a); pause(); const cur = Object.getOwnPropertyDescriptor(Animation.prototype, 'currentTime');
    const put = () => { if (state === 'idle') return; const t = T.now - t0; if (t >= end) { if (state !== 'finished') { state = 'finished'; if (['forwards', 'both'].includes(d.fill)) cur.set.call(a, Math.max(0, end - 0.001)); else cancel(); done(a); } } else { state = 'running'; cur.set.call(a, t); } };
    Object.defineProperties(a, { startTime: { get: () => t0, set: (v) => { t0 = v; put(); } }, playState: { get: () => state }, finished: { get: () => f }, currentTime: { get: () => (state === 'idle' ? null : Math.min(end, T.now - t0)), set: (v) => { t0 = T.now - v; put(); } },
      cancel: { value: () => { if (state !== 'idle') { const was = state; state = 'idle'; cancel(); if (was !== 'finished') broken(new DOMException('cancelled', 'AbortError')); } } }, finish: { value: () => { t0 = T.now - end; put(); } } });
    made.push(put); put(); return a;
  };
  T.set = (t) => { T.now = t; made.forEach((p) => p()); return new Promise((ok) => frame(() => frame(() => frame(ok)))); };
};
const b = await chromium.launch(), t = await phone(b, { w, h, dpr: +opt('dpr', 1), wide: w >= 900, reduced: !!opt('reduced', false), start: opt('start', ''), init: clock }); await t.wait(500);
if (opt('scroll', 0)) { await t.page.evaluate((y) => scrollTo(0, y === 'end' ? 1e6 : +y), opt('scroll')); await t.wait(400); }
const CLICK = "dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}))";
const base = 100000; await t.page.evaluate((x) => { window.__T.on = true; return window.__T.set(x); }, base);
const at = (part) => t.page.evaluate((s) => { const P = { boutique: [438, 885], custom: [740, 960], brides: [440, 452], methodology: [775, 357], heritage: [102, 535], maison: [450, 112], journal: [567, 735], home: [440, 452] }[s], r = document.querySelector('.ground > .picture').getBoundingClientRect(); return [r.left + (P[0] * r.width) / 900, r.top + (P[1] * r.width) / 900 + (matchMedia('(pointer: coarse)').matches ? 6 : 0)]; }, part);
let T = 0;
const act = async (what) => {
  const [k, ...r] = what.split(':'), arg = r.join(':');
  if (k === 'tap') { await t.finger.down(...(await at(arg))); await t.finger.up(); }
  else if (k === 'hold') await t.finger.down(...(await at(arg)));
  else if (k === 'lift') await t.finger.up();
  else if (k === 'on') { const p = await t.page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, Math.max(r.top + 40, 90)]; }, arg); await t.finger.down(...p); await t.finger.up(); await t.wait(60); }
  else if (k === 'click') { const p = await at(arg); await t.page.mouse.move(p[0] + 1, p[1]); await t.wait(90); await t.page.mouse.down(); await t.page.mouse.up(); }
  else if (k === 'over') { const p = await at(arg); await t.page.mouse.move(p[0] + 1, p[1]); await t.wait(90); }
  else if (k === 'logo') await t.page.evaluate(`document.querySelector('.wordmark').${CLICK}`);
  else if (k === 'foot') await t.page.evaluate(`[...document.querySelectorAll('main > .end > .back-home')].at(-1).${CLICK}`);
  else if (k === 'back') await t.page.evaluate(() => history.back());
  else if (k === 'menu') await t.page.evaluate(`document.querySelector('[data-open="menu"]').${CLICK}`);
  else if (k === 'js') await t.page.evaluate(arg.replaceAll('CLICK', CLICK));
  await t.wait(30);
};
const dir = fs.mkdtempSync('film/strip-'), shots = [];
const shot = async (ms) => { const f = `${dir}/${String(shots.length).padStart(4, '0')}.png`; await t.page.screenshot({ path: f, ...(crop && { clip: { x: crop[0], y: crop[1], width: crop[2], height: crop[3] } }) }); shots.push([ms, f]); };
await shot(-1);
for (; T <= until; T += step) {
  await t.page.evaluate((x) => window.__T.set(x), base + T);
  while (todo.length && todo[0][0] <= T) await act(todo.shift()[1]);
  await t.page.evaluate((x) => window.__T.set(x), base + T); await shot(T);
}
await b.close();
execFileSync('python3', ['-c', `
import sys, json
from PIL import Image, ImageDraw, ImageFont
shots, cols, s, out = json.loads(sys.argv[1]), int(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
ims = [(t, Image.open(f).convert('RGB')) for t, f in shots]; w, h = int(ims[0][1].width * s), int(ims[0][1].height * s); rows = -(-len(ims) // cols)
sheet = Image.new('RGB', (cols * (w + 6) + 6, rows * (h + 24) + 6), (90, 90, 90)); d = ImageDraw.Draw(sheet); font = ImageFont.load_default(size=13)
for i, (t, im) in enumerate(ims):
    x, y = 6 + (i % cols) * (w + 6), 6 + (i // cols) * (h + 24); d.text((x + 2, y), 'before' if t < 0 else f'{t:g} ms', fill=(255, 255, 255), font=font); sheet.paste(im.resize((w, h), Image.LANCZOS), (x, y + 18))
sheet.save(out)
`, JSON.stringify(shots), String(opt('cols', 8)), String(opt('scale', 0.5)), `film/${name}.png`]);
fs.rmSync(dir, { recursive: true }); console.log(`film/${name}.png`, shots.length, 'pictures', t.errors.length ? 'ERRORS ' + t.errors.join(' | ') : 'no errors'); process.exit(0);
