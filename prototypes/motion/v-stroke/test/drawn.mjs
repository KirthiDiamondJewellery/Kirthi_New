// The photograph is tapped, and the same finger comes back at the same place and draws it down while it still opens. Afterwards a tap alone, twice: it stays open. usage: URL=... node test/drawn.mjs [--gaps 60,150,250,350,450]
import { chromium, phone, report, opt } from './lib.mjs';
const r = report(), b = await chromium.launch(), t = await phone(b); setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const y = () => t.page.evaluate(() => { const r = document.querySelector('#viewer .viewer-window').getBoundingClientRect(); return Math.round(r.top + r.height / 2); });
const see = () => t.page.evaluate(() => [document.documentElement.dataset.view, document.querySelector('#viewer').open].join());
for (const gap of String(opt('gaps', '60,150,250,350,450')).split(',').map(Number)) {
  await t.page.evaluate(() => { location.hash = '#/piece'; }); await t.wait(500);
  const p = await t.mid('[data-page="piece"] .gallery .slot');
  await t.finger.tap(...p, 50); await t.wait(gap); await t.finger.down(...p); await t.finger.slide(p, [p[0], p[1] + 200], 30); const a = await y(); await t.finger.slide([p[0], p[1] + 200], [p[0], p[1] + 300], 10); const z = await y(); await t.finger.up(); await t.wait(700); const n = await see();
  r.ok(`drawn away ${gap} ms after it was tapped`, z - a > 60 && n === 'piece,false', `the last 100 px of the finger moved it by ${z - a}; ${n}`); if (n !== 'piece,false') { await t.page.keyboard.press('Escape'); await t.wait(500); }
  await t.finger.tap(...p, 50); await t.wait(gap); await t.finger.tap(p[0] + 2, p[1] + 3, 50); await t.wait(800); const m = await see(); r.ok(`  tapped twice, ${gap} ms between: it stays open, not enlarged`, m === 'piece,true', m); await t.page.keyboard.press('Escape'); await t.wait(500);
}
r.ok('no errors', !t.errors.length, t.errors.slice(0, 2)); await b.close(); process.exit(r.end() ? 1 : 0);
