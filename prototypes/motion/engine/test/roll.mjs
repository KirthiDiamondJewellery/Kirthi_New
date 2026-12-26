// The page still rolls after a swipe. A finger that lands on the necklace then only stops it, as everywhere on a phone; a tap on a page at rest opens as ever, also right after it has stopped. usage: URL=... node test/roll.mjs
import { chromium, phone, report } from './lib.mjs';
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 95000 * (process.env.LONG ?? 1)).unref();
const r = report(), b = await chromium.launch();
const look = (t) => t.page.evaluate(() => [Math.round(scrollY), document.documentElement.dataset.view, document.querySelector('[data-pn-title]').textContent]);
for (const [wait, part, way] of [[40, 'boutique', 90], [120, 'boutique', 90], [40, 'custom', 60], [150, 'custom', 60], [250, 'custom', 60]]) {
  for (let n = 1; ; n++) {
  const t = await phone(b, { init: () => { window.__rolls = []; addEventListener('scroll', (e) => window.__rolls.push(e.timeStamp)); addEventListener('pointerdown', (e) => (window.__lands = e.timeStamp), true); } }); t.finger.down(200, 700); await t.finger.sleep(8); await t.finger.slide([200, 700], [203, 700 - way], 5, 10); await t.finger.up(); await t.wait(wait);
  const y0 = (await look(t))[0], p = await t.at(part), free = await t.page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.frame'), p); await t.finger.tap(...p, 60); const y1 = (await look(t))[0]; await t.wait(700); const [y2, view, name] = await look(t);
  // On a crowded machine the swipe is over before the second finger lands, or the pictures come too far apart, or the page has rolled so far that the part lies under the header: then it is tried again, up to six times
  const rolling = await t.page.evaluate(() => { const [a, b, c] = window.__rolls.filter((x) => x <= window.__lands).slice(-3); return window.__lands - c < 100 && c - b < 100 && b - a < 100; });
  if (!rolling || !free) { await t.ctx.close(); if (n < 6) continue; console.log(`skip ${wait} ms after a swipe: in six tries the page never still rolled, with the part in sight, when the finger landed`); break; }
  r.ok(`${wait} ms after a swipe, still rolling: the finger stops it and opens nothing`, view === 'home' && name.startsWith('Choose'), { rolledTo: y0, atTheTap: y1, end: y2, view, name, finger: p.map(Math.round) });
  if (view === 'home') { await t.finger.tap(...(await t.at(part)), 60); await t.wait(600); r.ok('  and the next tap opens', (await look(t))[1] === part, await look(t)); }
  await t.ctx.close(); break;
  }
}
const t = await phone(b); t.finger.down(200, 700); await t.finger.sleep(20); await t.finger.slide([200, 700], [200, 600], 20, 16); await t.wait(150); await t.finger.up(); await t.wait(130); await t.finger.tap(...(await t.at('boutique')), 60); await t.wait(600);
r.ok('scrolled slowly, stopped, lifted, tapped 130 ms later: opens', (await look(t))[1] === 'boutique', await look(t)); await b.close(); r.end(); process.exit();
