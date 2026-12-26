// The first load, the keyboard, a mouse, less motion, and everything that can be missing. usage: node test/first.mjs [--only name]
import { chromium, phone, report, opt, URL } from './lib.mjs';
const only = opt('only', ''), r = report();
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
let b = await chromium.launch();
const run = async (name, fn, o = {}) => { if (only && !name.includes(only)) return; let t; try { t = await phone(b, o); await fn(t); } catch (e) { r.ok(name, false, String(e).slice(0, 300)); } if (t?.errors.length && !o.errors) r.ok(name + ': no errors', false, t.errors); await t?.ctx.close(); };
const state = (t) => t.page.evaluate(() => { const p = document.querySelector('.ground > .picture'), h = document.querySelector('[data-page]:not([hidden]) h1'), box = document.querySelector('[data-page]:not([hidden]) .frame')?.getBoundingClientRect(), q = p.getBoundingClientRect(), vis = (s) => { const e = p.querySelector(s); return e ? getComputedStyle(e).visibility === 'visible' : false; }; return { view: document.documentElement.dataset.view, h: h.textContent, drawing: 'drawing' in p.dataset, pieces: 'pieces' in p.dataset, lines: vis('.lines'), plain: vis('.plain'), canvas: vis('canvas'), off: box ? Math.max(...['left', 'top', 'width'].map((k) => Math.abs(box[k] - q[k]))) : null, running: document.getAnimations().filter((a) => a.playState === 'running').length, focus: document.activeElement?.outerHTML.slice(0, 60) }; });
const still = async (t, ms) => { await t.wait(ms); await t.page.waitForFunction(() => !document.getAnimations().length, null, { timeout: 4000 }).catch(() => {}); };      // on a crowded machine a movement begins late
const seen = (s) => (s.pieces && s.canvas) || (!s.drawing && s.plain);

await run('first load', async (t) => {
  await t.wait(2500); const s = await state(t); r.ok('first load ends with the finished necklace', seen(s) && s.running === 0, s);
  await t.page.reload(); await t.wait(600); const e = await state(t); r.ok('  and a second time it is simply there', seen(e), e);
}, { seen: false });
await run('touch during first load', async (t) => {
  await t.page.evaluate(() => sessionStorage.clear()); await t.page.goto('about:blank'); await t.page.goto(URL); await t.page.waitForFunction(() => document.documentElement.dataset.layer === ''); await t.wait(80);
  const p = await t.at('boutique'); await t.finger.tap(...p, 50); await still(t, 700); const s = await state(t); r.ok('a touch during the first load opens its page', s.view === 'boutique' && seen(s) && s.off < 0.6, s);
}, { seen: false });
await run('keyboard', async (t) => {
  const k = t.page.keyboard; for (let i = 0; i < 12; i++) { await k.press('Tab'); if (await t.page.evaluate(() => document.activeElement?.matches('.pn-dot'))) break; }
  const cap = () => t.page.evaluate(() => [document.activeElement?.dataset.s, document.querySelector('[data-pn-title]').textContent, getComputedStyle(document.activeElement).outlineStyle, document.getAnimations().length]);
  const a = await cap(); await k.press('Tab'); await k.press('Tab'); const c = await cap(); r.ok('focus names the part and shows a ring, without movement', a[1] === 'The Boutique' && c[0] === 'brides' && c[1] === 'Kirthi Brides' && c[2] === 'solid' && c[3] === 0, [a, c]);
  await k.press('Enter'); await t.wait(60); const s = await state(t); r.ok('Enter shows the finished page at once', s.view === 'brides' && s.running === 0 && s.off < 0.6 && s.focus.startsWith('<h1'), s);
  await t.page.goBack(); await t.wait(700); const e = await state(t); r.ok('going back gives the focus back', e.focus.includes('data-s="brides"'), e);
  await k.press('Shift+Tab'); const f = await cap(); r.ok('and the next part is named', f[0] === 'custom' && f[1] === 'Custom Jewellery', f);
}, { w: 1280, h: 800, wide: true });
await run('mouse', async (t) => {
  const p = await t.at('heritage'), m = t.page.mouse, cap = () => t.page.evaluate(() => document.querySelector('[data-pn-title]').textContent); await m.move(p[0] - 200, p[1] - 200); await m.move(p[0] + 18, p[1] + 10); await t.wait(30); const a = await cap(); await t.wait(90); const c = await cap(); await m.move(p[0] - 200, p[1] - 200); await t.wait(40); const d = await cap();
  r.ok('a mouse that rests names the part, one that passes does not', a.startsWith('Choose') && c === 'The Heritage' && d.startsWith('Choose'), [a, c, d]);
  await m.move(p[0] + 18, p[1] + 10); await t.wait(100); const cur = await t.page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return [e.dataset.s, getComputedStyle(e).cursor]; }, [p[0] + 18, p[1] + 10]); await m.down(); await t.wait(40); await m.up(); await t.wait(800); const s = await state(t); r.ok('a click opens it', cur[0] === 'heritage' && cur[1] === 'pointer' && s.view === 'heritage' && s.running === 0, { cur, ...s });
  const q = await t.mid('[data-page="heritage"] .homeward'); await m.move(...q); const up = await t.page.waitForFunction(() => { const u = document.querySelector('.ground > .picture').getBoundingClientRect().width / document.querySelector('[data-page="heritage"] .frame').offsetWidth; return u > 1.02 && u; }, null, { timeout: 4000 }).then((x) => x.jsonValue(), () => 0); await m.down(); await m.up(); await t.wait(700); const e = await state(t); r.ok('on a page the necklace is picked up a little and leads home', up > 1.02 && up < 1.04 && e.view === 'home' && e.off < 0.6, { up, ...e });
}, { w: 1440, h: 900, wide: true });
await run('double click', async (t) => {
  const p = await t.at('brides'), m = t.page.mouse; await m.move(...p); await t.wait(120); await m.dblclick(...p); await t.wait(900); const s = await state(t); r.ok('a double click opens the page and stays there', s.view === 'brides', s);
}, { w: 1440, h: 900, wide: true });
await run('less motion', async (t) => {
  const p = await t.at('boutique'), box = () => t.page.evaluate(() => { const q = document.querySelector('.ground > .picture').getBoundingClientRect(); return [q.left, q.top, q.width].map(Math.round).join(); }); const a = await box();
  await t.page.evaluate(() => { const q = document.querySelector('.ground > .picture'), l = (window.__dim = []), end = performance.now() + 2500; (function f() { const r = q.getBoundingClientRect(); l.push([[r.left, r.top, r.width].map(Math.round).join(), +getComputedStyle(q).opacity]); if (performance.now() < end) requestAnimationFrame(f); })(); });      // in every frame: a crowded machine is too slow to be asked from outside
  await t.finger.tap(...p, 50); await still(t, 900); const l = await t.page.evaluate(() => window.__dim), c = await box(), s = await state(t), places = [...new Set(l.map((x) => x[0]))], o = Math.min(...l.map((x) => x[1]));
  r.ok('less motion: nothing travels, one fade', places.every((x) => x === a || x === c) && a !== c && o >= 0.7 && o < 0.9 && s.running === 0 && s.view === 'boutique', { places, dimmest: o, ...s });
}, { reduced: true });
await run('no necklace data', async (t) => { await t.wait(600); const p = await t.at('journal'); await t.finger.tap(...p); await still(t, 700); const s = await state(t); r.ok('without the stones the picture stands there and is carried', s.view === 'journal' && s.plain && !s.pieces && !s.drawing && s.off < 0.6, s); }, { errors: true, route: (p) => p.route('**/{triangles,pieces}.json', (x) => x.abort()) });
await run('no storage', async (t) => { await t.wait(2200); const s = await state(t); r.ok('without storage: no first load, everything there', seen(s), s); }, { seen: false, init: () => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('no'); } }) });
await run('direct link', async (t) => { const s = await state(t); r.ok('a direct link shows the finished page', s.view === 'maison' && seen(s) && s.off < 0.6, s); }, { start: '#/maison', seen: false });
if (!only || 'webgl'.includes(only)) { await b.close(); b = await chromium.launch({ args: ['--disable-gpu', '--disable-webgl', '--disable-3d-apis', '--disable-software-rasterizer'] }); await run('no webgl', async (t) => { await t.wait(400); const p = await t.at('custom'); await t.finger.tap(...p); await still(t, 700); const s = await state(t); r.ok('without WebGL the picture stands there and is carried', s.view === 'custom' && s.plain && !s.drawing && s.off < 0.6, s); }, { errors: true }); }
if (!only || 'script'.includes(only)) { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false }), p = await ctx.newPage(); await p.goto(URL); await p.waitForTimeout(300); await p.screenshot({ path: 'film/noscript.png' }); r.ok('without script: picture taken', true, 'film/noscript.png'); await ctx.close(); }
await b.close(); r.end();
