// What the browser calls a jump of the layout, and what it was that jumped: on the first load, on the way to a page, home again, by the menu. Not counted by it is what comes within half a second
// of a touch; here that may not happen either. usage: URL=... node test/shift.mjs [--part boutique] [--wide]
import { chromium, phone, opt, report } from './lib.mjs';
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const b = await chromium.launch(), r = report(), part = opt('part', 'boutique'), wide = !!opt('wide', false);
const init = () => { window.__shift = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__shift.push([e.startTime, e.value, e.hadRecentInput, e.sources.map((s) => `${s.node?.nodeName}.${s.node?.className ?? ''} ${[s.previousRect, s.currentRect].map((r) => [r.x, r.y, r.width, r.height].map(Math.round)).join(' -> ')}`)]); }).observe({ type: 'layout-shift', buffered: true }); };
for (const seen of [false, true]) {
  const t = await phone(b, { ...(wide && { wide, w: 1440, h: 900 }), init, seen }), touch = (p) => (wide ? t.page.mouse.click(...p) : t.finger.tap(...p));
  const say = async (name) => { const l = await t.page.evaluate(() => window.__shift.splice(0)), sum = l.reduce((s, e) => s + e[1], 0); r.ok(`${seen ? 'later visit' : 'first visit'}, ${name}: ${sum.toFixed(4)}`, sum < 0.001, l.map((e) => `at ${Math.round(e[0])} ${e[1].toFixed(4)} ${e[2] ? '(after a touch)' : ''} ${e[3].join(' | ')}`).join('; ')); };
  await t.wait(2200); await say('the page opened'); if (!seen) { await t.ctx.close(); continue; }
  await touch(await t.at(part)); await t.wait(1800); await say('to ' + part);
  await t.page.goBack(); await t.wait(1500); await say('and back');
  await touch(await t.mid('.menu-btn')); await t.wait(700); await touch(await t.mid('#menu a[href="#/heritage"]')); await t.wait(1600); await say('by the menu to The Heritage');
  await touch(await t.mid('.wordmark')); await t.wait(1500); await say('home by the logo');
  if (t.errors.length) r.ok('no errors', false, t.errors); await t.ctx.close();
}
await b.close(); r.end(); process.exit();
