// What happens when somebody does something while the necklace is on its way. Real touches.
// Every run is measured on the screen, frame by frame: the necklace may never jump. usage: node test/turns.mjs [--only name] [--cpu 1]
import { chromium, phone, report, opt } from './lib.mjs';
import { nearest } from '../src/motion/touch.js';
const only = opt('only', ''), cpu = +opt('cpu', 1), r = report(), most = process.env.TEXT > 1 ? 80 : 60;      // px a frame; with larger text home is taller, and the edge has a longer way
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, +opt('limit', 57 * (process.env.LONG ?? 1)) * 1000).unref();
const b = await chromium.launch();
// Notes the place of the picture and of the edge in every frame, until told to stop
const watch = (t) => t.page.evaluate(() => { const p = document.querySelector('.ground > .picture'), g = document.querySelector('.ground'); window.__way = []; const f = () => { const q = p.getBoundingClientRect(); window.__way.push([document.timeline.currentTime, q.left + q.width / 2, q.top + q.height / 2, q.width, g.getBoundingClientRect().bottom, scrollY]); window.__w = requestAnimationFrame(f); }; f(); });
// Where a spot of the moving picture will be when the finger gets there: 15 ms after two frames have been watched
const spot = (t, x, y) => t.page.evaluate(([x, y]) => new Promise((ok) => {
  const at = () => { const r = document.querySelector('.ground > .picture').getBoundingClientRect(); return [r.left + x * r.width, r.top + y * r.height]; }, a = at(), t0 = performance.now();
  requestAnimationFrame(() => requestAnimationFrame(() => { const b = at(), d = performance.now() - t0; ok(b.map((v, i) => v + ((v - a[i]) / d) * 15)); }));
}), [x, y]);
// The largest step from frame to frame, and the largest change of speed, px per 16.7 ms
const way = (t) => t.page.evaluate(() => { cancelAnimationFrame(window.__w); const w = window.__way; let step = 0, jerk = 0, before = null; for (let i = 1; i < w.length; i++) { const dt = Math.max(16, w[i][0] - w[i - 1][0]) / 16.7, d = [1, 2, 3, 4].map((k) => (w[i][k] - w[i - 1][k]) / dt); step = Math.max(step, ...d.map(Math.abs)); if (before) jerk = Math.max(jerk, ...d.map((x, k) => Math.abs(x - before[k]))); before = d; } const e = w.at(-1); return { frames: w.length, step: +step.toFixed(1), jerk: +jerk.toFixed(1), end: e.slice(1, 5).map((x) => +x.toFixed(1)) }; });
const state = (t) => t.page.evaluate(() => { const h = document.querySelector('[data-page]:not([hidden]) h1'), box = document.querySelector('[data-page]:not([hidden]) .frame')?.getBoundingClientRect(), p = document.querySelector('.ground > .picture').getBoundingClientRect(), g = document.querySelector('.ground').getBoundingClientRect(), paper = document.querySelector('[data-page]:not([hidden]) .paper')?.getBoundingClientRect(); return { view: document.documentElement.dataset.view, h: h.textContent, op: getComputedStyle(h).opacity, leaf: document.querySelectorAll('[data-leaf]').length, flights: document.querySelectorAll('.flight,.plate').length, off: box ? Math.max(...['left', 'top', 'width'].map((k) => Math.abs(box[k] - p[k]))) : null, gap: paper ? Math.abs(paper.top - g.bottom) : null, menu: document.querySelector('#menu').open, steps: history.length, running: document.getAnimations().filter((a) => a.playState === 'running').length, shown: document.querySelector('.ground > .picture').dataset.state }; });
const fine = (s, view) => s.view === view && s.op === '1' && s.leaf === 0 && s.flights === 0 && (s.off === null || s.off < 0.6) && (s.gap === null || s.gap < 0.6 || view === 'home') && s.running === 0;
const run = async (name, fn, o = {}) => { if (only && !name.includes(only)) return; const t = await phone(b, { cpu, ...o }); try { await fn(t); } catch (e) { r.ok(name, false, String(e).slice(0, 300)); } if (t.errors.length) r.ok(name + ': no errors', false, t.errors); await t.ctx.close(); };

// A second finger on the necklace while it is on its way to The Boutique: it aims at the same part, or at another one. On a crowded machine it comes too late for the moving part. So the page says where and when it
// really came down, the page's own table (touch.js) says what that means, and that has to happen: another part turns the run, the same one or none leaves it alone, 600 ms after a page has opened it is the way home. (The page counts these from the end of its change, somewhere
// between the two moments noted here. They lie a few ms apart, on a crowded machine more than 20: a finger that lands on the limit just then may mean either)
const listen = (t) => t.page.evaluate(() => { addEventListener('page', () => { window.__opened = performance.now(); queueMicrotask(() => (window.__begun = performance.now())); }); addEventListener('pointerdown', (e) => { const p = document.querySelector('.ground > .picture').getBoundingClientRect(), k = 900 / p.width; window.__down = { at: [(e.clientX - p.left) * k, (e.clientY - 6 - p.top) * k], k, box: !!e.target.closest('.frame'), since: e.timeStamp - (window.__opened ?? Infinity), late: window.__begun - window.__opened }; }, true); });
let others = 0;
for (const ms of [120, 250, 400]) for (const [aim, x, y] of [['the same part', 0.487, 0.734], ['another part', 0.113, 0.444]]) await run(`second finger ${ms} ${aim}`, async (t) => {
  await listen(t); const p = await t.at('boutique'), n = (await state(t)).steps; await watch(t); await t.finger.tap(...p, 50); await t.wait(ms - 85);
  await t.finger.tap(...(await spot(t, x, y)), 50); await t.wait(1100); const s = await state(t), w = await way(t), d = await t.page.evaluate(() => window.__down);
  const hit = !d.box ? null : d.since > 600 ? 'home' : nearest(d.at, d.k), want = hit && hit !== 'boutique' ? hit : 'boutique', either = d.since > 599 && d.since - d.late < 601; if (want !== 'boutique' && want !== 'home') others++;
  r.ok(`a second finger at ${ms} ms, meant for ${aim}: came ${d.since < 0 ? 'before the page had opened' : 'at ' + Math.round(d.since)} on ${hit ?? 'nothing'}, and ${want === 'boutique' ? 'the run goes on' : want + ' opens'}`, (fine(s, want) && s.steps === (want === 'home' ? n + 2 : n + 1) && w.step < most) || either, { ...s, ...w, late: Math.round(d.late) });
  if (want === 'home') return; await t.page.goBack(); await t.wait(700); r.ok('  and one step back is home', (await t.view()) === 'home', await t.view());
});
if (!only) r.ok('another part was opened during the run at least twice', others > 1, others);
for (const ms of [60, 150, 300]) await run(`back ${ms}`, async (t) => {
  const p = await t.at('journal'); await watch(t); await t.finger.tap(...p, 50); await t.wait(ms); t.page.evaluate(() => history.back()); await t.wait(1000); const s = await state(t), w = await way(t); r.ok(`back after ${ms} ms`, fine(s, 'home') && w.step < most, { ...s, ...w });
});
await run('menu during', async (t) => {
  const p = await t.at('maison'), m = await t.mid('[data-open="menu"]'); await watch(t); await t.finger.tap(...p, 50); await t.wait(150); await t.finger.tap(...m, 40); await t.wait(900); const s = await state(t), w = await way(t); r.ok('the menu opens during the run, and the run goes to its end', s.menu && s.view === 'maison' && s.leaf === 0 && s.off < 0.6 && w.step < most, { ...s, ...w });
  const l = await t.mid('#menu a[href="#/journal"]'); await t.finger.tap(...l, 40); await t.wait(900); const e = await state(t); r.ok('  and a link in it shows the finished page', fine(e, 'journal') && !e.menu, e);
});
await run('turned during', async (t) => {
  const p = await t.at('heritage'); await t.finger.tap(...p, 50); await t.wait(150); await t.page.setViewportSize({ width: 844, height: 390 }); await t.wait(1000); const s = await state(t); r.ok('the phone turned during the run', fine(s, 'heritage'), s);
  await t.page.setViewportSize({ width: 390, height: 844 }); await t.wait(600); const e = await state(t); r.ok('  and turned back', fine(e, 'heritage'), e);
});
await run('scrolled during', async (t) => {
  const p = await t.at('brides'); await t.finger.tap(...p, 50); await t.wait(100); await t.finger.down(200, 700); await t.finger.slide([200, 700], [200, 532], 12); await t.finger.up(); await t.wait(900); const s = await state(t), y = await t.page.evaluate(() => scrollY); r.ok('scrolled during the run', fine(s, 'brides') && y > 60, { ...s, y });
});
await run('double tap', async (t) => {
  const p = await t.at('methodology'); await t.finger.tap(...p, 40); await t.wait(60); await t.finger.tap(...p, 40); await t.wait(900); const s = await state(t), z = await t.page.evaluate(() => visualViewport.scale); r.ok('a double tap opens the page once', fine(s, 'methodology') && z === 1, { ...s, z });
});
await run('to and fro', async (t) => {
  await watch(t); for (const part of ['boutique', 'custom', 'heritage']) { const p = await t.at(part); await t.finger.tap(...p, 40); await t.wait(180); const h = await t.mid('.wordmark'); await t.finger.tap(...h, 40); await t.wait(160); }
  await t.wait(900); const s = await state(t), w = await way(t); r.ok('three times to and fro in two seconds', fine(s, 'home') && w.step < most, { ...s, ...w });
});
await b.close(); r.end();
