// The rest: a long press, a browser that shows its own way back, layout shift, sizes of targets, widths. usage: node test/more.mjs [--only <name>]
import { chromium, phone, report, opt } from './lib.mjs';
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const r = report(), b = await chromium.launch(), only = opt('only', '');
const run = async (name, fn, o) => { if (only && !name.includes(only)) return; const t = await phone(b, o); try { await fn(t); } catch (e) { r.ok(name, false, String(e).slice(0, 200)); } if (t.errors.length) r.ok(name + ': no errors', false, t.errors); await t.ctx.close(); };
const PAGES = ['', '#/boutique', '#/heritage', '#/maison', '#/custom', '#/brides', '#/journal', '#/methodology'];

await run('long press', async (t) => {
  await t.page.evaluate(() => { window.__menu = []; addEventListener('contextmenu', (e) => __menu.push([e.pointerType, e.defaultPrevented])); });
  const p = await t.at('brides'); await t.finger.down(...p); await t.wait(1200); const held = [await t.view(), await t.page.evaluate(() => document.querySelector('[data-pn-title]').textContent), await t.page.evaluate(() => __menu), await t.page.evaluate(() => String(getSelection()))];
  await t.finger.up(); await t.wait(700); const v = await t.view(); r.ok('a finger held for 1.2 s: no menu of the browser, the name stays, lifting opens it', held[0] === 'home' && held[1] === 'Kirthi Brides' && held[2].every((m) => m[1]) && !held[3] && v === 'brides', { held, v });
});
await run('own way back', async (t) => {
  await t.finger.tap(...(await t.at('journal'))); await t.wait(900);
  const seen = await t.page.evaluate(() => new Promise((ok) => { addEventListener('popstate', () => { const n = document.getAnimations().filter((a) => a.playState === 'running' && a.effect.target.closest('.ground, main')).length; requestAnimationFrame(() => ok([n, document.documentElement.dataset.view, getComputedStyle(document.querySelector('[data-page="home"] h1')).opacity, Math.round(document.querySelector('.picture').getBoundingClientRect().left - document.querySelector('[data-page="home"] .frame').getBoundingClientRect().left)])); }); history.back(); }));
  r.ok('the browser has shown its own way back: the finished page, nothing moves', seen.join() === '0,home,1,0', seen);
}, { init: () => Object.defineProperty(PopStateEvent.prototype, 'hasUAVisualTransition', { get: () => true }) });
await run('scroll position', async (t) => {
  await t.finger.tap(...(await t.at('boutique'))); await t.wait(900); await t.page.evaluate(() => scrollTo(0, 700)); await t.wait(100); await t.page.evaluate(() => { location.hash = '#/journal'; }); await t.wait(500); const top = await t.page.evaluate(() => scrollY); await t.page.goBack(); await t.wait(700); const back = await t.page.evaluate(() => [scrollY, document.documentElement.dataset.view]);
  r.ok('a new page begins at its top, and going back finds the place again', top === 0 && back.join() === '700,boutique', { top, back });
  await t.page.reload(); await t.wait(900); r.ok('  and so does loading the page again', (await t.page.evaluate(() => scrollY)) === 700, await t.page.evaluate(() => scrollY));
});
for (const w of [360, 390, 1440]) await run(`sizes at ${w}`, async (t) => {
  const bad = [];
  for (const p of PAGES) { await t.page.evaluate((h) => { location.hash = h || '#/home'; scrollTo(0, 0); }, p); await t.wait(250);
    bad.push(...(await t.page.evaluate((p) => { const out = [], W = innerWidth; if (document.documentElement.scrollWidth > W) out.push(`${p}: ${document.documentElement.scrollWidth} px wide`);
      for (const a of document.querySelectorAll('header a, header button, .dock a, .frame a, .back-home, .proto-switch button, .proto-switch label')) { const r = a.getBoundingClientRect(); if (r.width && (r.height < 44 || r.width < 44)) out.push(`${p}: ${a.className || a.textContent.trim().slice(0, 20)} ${Math.round(r.width)}x${Math.round(r.height)}`); } return out; }, p))); }
  r.ok(`no page is wider than ${w} px, and what is mine to touch is at least 44 px`, !bad.length, [...new Set(bad)].slice(0, 12));
}, { w, h: w > 900 ? 900 : 844, wide: w > 900 });
await run('shift', async (t) => {
  await t.wait(1500); const load = await t.page.evaluate(() => __cls.splice(0)); const steps = [];
  const p = await t.at('heritage'); await t.finger.down(...p); await t.finger.slide(p, [250, 420], 30, 30); await t.wait(300); await t.finger.up(); await t.wait(900); steps.push(await t.page.evaluate(() => __cls.splice(0)));
  await t.page.goBack(); await t.wait(900); steps.push(await t.page.evaluate(() => __cls.splice(0)));
  for (const part of ['boutique', 'maison']) { await t.finger.tap(...(await t.at(part))); await t.wait(1100); await t.page.goBack(); await t.wait(900); } steps.push(await t.page.evaluate(() => __cls.splice(0)));
  const sum = (a) => +a.reduce((s, e) => s + e.v, 0).toFixed(4); r.ok('layout shift: loading, names while sliding, opening and going back', sum(load) < 0.02 && steps.every((s) => sum(s) < 0.02), { load: sum(load), steps: steps.map(sum), what: [...load, ...steps.flat()].filter((e) => e.v > 0.001).slice(0, 6) });
}, { seen: false, init: () => { window.__cls = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => __cls.push({ v: e.value, input: e.hadRecentInput, by: e.sources?.map((s) => s.node?.className || s.node?.nodeName).join() }))).observe({ type: 'layout-shift', buffered: true }); } });
await b.close(); r.end();
