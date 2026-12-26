// A trial of the menu of the newest shared engine: a name chosen, back at once, the menu opened again before the sheet has gone, and a name further up chosen. Is any name left faint after that?
//   URL=http://localhost:4332/round.html node tools/orphan.mjs
import { chromium, phone } from '../test/lib.mjs';
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 55000).unref();
const b = await chromium.launch();
for (const [first, second, a, c, d] of [['journal', 'maison', 40, 40, 90], ['journal', 'boutique', 40, 40, 90], ['journal', 'custom', 90, 40, 140], ['maison', 'brides', 20, 60, 60]]) {
  const t = await phone(b, {}), button = await t.mid('[data-open="menu"]');
  await t.finger.tap(...button, 40); await t.wait(700);
  const x = await t.mid(`#menu [data-nav="${first}"]`), y = await t.mid(`#menu [data-nav="${second}"]`);
  await t.page.evaluate(() => { window.__log = []; const t0 = performance.now(); for (const n of ['page', 'click']) addEventListener(n, (e) => __log.push(`${n} ${e.target?.textContent?.trim().slice(0, 12) ?? ''} ${Math.round(performance.now() - t0)}`), true); });
  await t.finger.tap(...x, 40); await t.finger.sleep(a);
  await t.page.evaluate(() => history.back()); await t.finger.sleep(c);
  await t.finger.tap(...button, 40); await t.finger.sleep(d);
  await t.finger.tap(...y, 40); await t.page.waitForTimeout(1800);
  const is = await t.page.evaluate(() => ({ view: document.documentElement.dataset.view, faint: [...document.querySelectorAll('#menu .menu-first, #menu .menu-names li')].filter((e) => getComputedStyle(e).opacity !== '1').map((e) => e.textContent.trim().slice(0, 14) + ' ' + getComputedStyle(e).opacity), log: __log.join(' | ') }));
  console.log(first, '->', second, JSON.stringify(is));
  if (is.faint.length) { await t.finger.tap(...button, 40); await t.wait(700); await t.page.screenshot({ path: new globalThis.URL(`./orphan-${second}.png`, import.meta.url).pathname }); }
  await t.ctx.close();
}
await b.close();
