// Is a version called when it should be, and with what? Builds test/versions/probe.js, a version that notes every call. usage: node test/hooks.mjs
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const me = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
execFileSync('node', ['build.mjs', 'test/versions/probe.js'], { cwd: me });
process.env.URL ??= 'http://localhost:4300/probe.html';
const { chromium, phone: ph, report } = await import('./lib.mjs'), r = report(), b = await chromium.launch();
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 55000 * (process.env.LONG ?? 1)).unref();
const calls = (t) => t.page.evaluate(() => window.__calls.splice(0)), short = (c) => c.map((x) => `${x.what}:${x.state}`).join(' ');
let t = await ph(b, { seen: false }); await t.wait(2200); let c = await calls(t); r.ok('first load calls first', short(c) === 'first:whole' && c[0].there && c[0].box === 'whole', c);
const p = await t.at('journal'); await t.finger.down(...p); await t.wait(150); await t.finger.up(); await t.wait(1100); c = await calls(t);
r.ok('a tap: press, then go with everything under way', short(c) === 'press:journal go:journal' && c[1].was === 'whole' && !c[1].back && c[1].title === 'The Journal' && c[1].box === 'journal' && c[1].words === 'words' && c[1].moving === 1 && Math.hypot(c[1].at[0] - 567, c[1].at[1] - 735) < 30 && c[1].page === 'journal', c);
await t.finger.tap(...(await t.mid('.wordmark'))); await t.wait(900); c = await calls(t); r.ok('back: go, towards home', short(c) === 'go:whole' && c[0].back && c[0].was === 'journal' && c[0].how === 'travel', c);
const h = await t.at('heritage'); await t.finger.down(...h); await t.wait(60); await t.finger.slide(h, [h[0] - 50, h[1] - 90], 10); await t.wait(80); await t.finger.up(); await t.wait(300); c = await calls(t); r.ok('sliding off: release', short(c) === 'press:heritage release:whole', c);
await t.page.evaluate(() => scrollTo(0, 0)); await t.wait(100); await t.finger.tap(...(await t.at('maison'))); await t.wait(900); await calls(t); await t.finger.tap(...(await t.mid('[data-page="maison"] .homeward'))); await t.wait(900); c = await calls(t); r.ok('the necklace on a page: press for whole, then go home', short(c) === 'press:whole go:whole' && c[1].back && c[0].back, c);
await t.page.evaluate(() => { location.hash = '#/custom'; }); await t.wait(300); c = await calls(t); r.ok('an address written by hand: cut', short(c) === 'cut:custom' && c[0].how === 'cut' && c[0].moving === 0, c);
if (t.errors.length) r.ok('no errors', false, t.errors); await t.ctx.close();
t = await ph(b, { start: '#/heritage' }); c = await calls(t); r.ok('a direct link: cut, once stones and gold are there', short(c) === 'cut:heritage' && c[0].there && c[0].title === 'The Heritage', c); await t.ctx.close();
// Back to a page that was left deep down: the dark goes up first, and the gold of that page is asked for when it has gone. If it is called back on the way, it never is
t = await ph(b, { start: '#/heritage' }); for (const turned of [false, true]) {
  await t.page.evaluate(() => scrollTo(0, 1200)); await t.wait(150); await t.finger.tap(...(await t.mid('.wordmark'))); await t.wait(900); await calls(t); await t.page.evaluate(() => history.back()); await t.wait(70); const early = short(await calls(t)); if (turned) await t.page.evaluate(() => history.forward()); await t.wait(900); c = await calls(t);
  r.ok(turned ? 'back to a page left deep down, and forward again on the way: go for home, no cut for the page' : 'back to a page left deep down: cut, when the dark has gone', early === '' && (turned ? /^(go|cut):whole$/.test(short(c)) : short(c) === 'cut:heritage' && c[0].was === 'whole' && c[0].box === 'heritage'), [early, c]); if (turned) { await t.page.evaluate(() => history.back()); await t.wait(700); }
}
await t.ctx.close();
t = await ph(b, { reduced: true }); await calls(t); await t.finger.tap(...(await t.at('boutique'))); await t.wait(400); c = await calls(t); r.ok('less motion: press and cut only', short(c) === 'press:boutique cut:boutique' && c[1].calm && c[1].how === 'cut', c); await t.ctx.close();
// first() of this version lasts 1,500 ms, and the opening is over when that and the stones are done. A touch before that ends it and calls cut for home: also when the stones lie already and only first() is still at work.
// The time is counted from the call of first(), not from the loading of the page: on a crowded machine that can take seconds. A finger that landed too late says nothing, and is tried again
for (const after of [550, 1150]) for (let n = 1; ; n++) {
  t = await ph(b, { seen: false, init: () => addEventListener('pointerdown', (e) => (window.__lands ??= e.timeStamp), true) }); const p = await t.at('boutique');
  await t.page.waitForFunction((ms) => performance.now() - window.__calls?.[0]?.when > ms, after); await t.finger.down(...p); await t.wait(120); await t.finger.up(); await t.wait(1000); c = await calls(t);
  const landed = Math.round((await t.page.evaluate(() => window.__lands)) - c[0].when);
  if (landed > 1450 && n < 6) { await t.ctx.close(); continue; }
  if (landed > 1450) console.log(`skip a touch ${after} ms into the first load: six times the finger landed too late`);
  else r.ok(`a touch ${landed} ms into the first load: cut for home, then the tap`, short(c) === 'first:whole cut:whole press:boutique go:boutique', c);
  if (t.errors.length) r.ok('no errors', false, t.errors); await t.ctx.close(); break;
}
t = await ph(b, { seen: false }); await t.page.waitForTimeout(2300); await t.finger.down(...(await t.at('boutique'))); await t.wait(120); await t.finger.up(); await t.wait(900); c = await calls(t);
r.ok('a touch after it: no cut', short(c) === 'first:whole press:boutique go:boutique', c); await t.ctx.close();
t = await ph(b, { wide: true, w: 1440, h: 900 }); await calls(t); const m = await t.at('custom'); await t.page.mouse.move(m[0] - 200, m[1] - 300); await t.page.mouse.move(...m); await t.wait(250); await t.page.mouse.click(...m); await t.wait(900); c = await calls(t);
r.ok('a mouse: press when it rests there, then go', short(c) === 'press:custom go:custom' && c[1].wide, c);
await t.page.keyboard.press('Escape'); await t.page.evaluate(() => history.back()); await t.wait(900); await calls(t); await t.page.focus('.pn-dot[data-s="brides"]'); await t.page.keyboard.press('Enter'); await t.wait(300); c = await calls(t);
r.ok('the keyboard: press and cut, nothing moves', c.at(-1).what === 'cut' && c.at(-1).state === 'brides' && c.at(-1).moving === 0 && c.some((x) => x.what === 'press' && x.how === 'cut'), c); await t.ctx.close();
t = await ph(b, { init: () => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : get.call(this, k, ...a); }; } });
await t.finger.tap(...(await t.at('journal'))); await t.wait(900); c = await t.page.evaluate(() => [window.__calls ?? [], document.documentElement.dataset.view, window.__stones]); r.ok('without WebGL: no calls at all, and the page is there', !c[0].length && c[1] === 'journal' && c[2] === null, c); if (t.errors.length) r.ok('no errors', false, t.errors); await t.ctx.close();
await b.close(); r.end(); process.exit();
