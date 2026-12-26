// Touched, held, and let go of without choosing: at home a part, on a page its necklace, by finger (it slides away) and by mouse (it leaves). A second later everything lies as before it, gold included.
// usage: URL=... node test/letgo.mjs [--wide: the mouse]
import { chromium, phone, report, opt, comparer } from './lib.mjs';
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 95000 * (process.env.LONG ?? 1)).unref();
const b = await chromium.launch(), r = report(), differ = await comparer(b), wide = !!opt('wide', false);
{
  const t = await phone(b, wide ? { wide, w: 1440, h: 900 } : {}), away = wide ? [700, 60] : [380, 700];
  for (const s of ['boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal', 'home']) for (const long of [120, 450]) {
    await t.page.evaluate((s) => { location.hash = '#/' + s; }, s); if (wide) await t.page.mouse.move(...away); await t.wait(1000);
    const before = await t.page.screenshot(), at = s === 'home' ? await t.at(long === 120 ? 'boutique' : 'journal') : await t.mid('[data-page]:not([hidden]) .homeward'), state = () => t.page.evaluate(() => [document.documentElement.dataset.view, scrollY, !!document.querySelector('[data-near], .ground[data-press], [data-press]')].join());
    let held; if (wide) { await t.page.mouse.move(at[0] - 2, at[1]); await t.page.mouse.move(...at); await t.wait(long); held = await t.page.screenshot(); await t.page.mouse.move(...away, { steps: 4 }); }
    else { await t.finger.down(...at); await t.wait(long); held = await t.page.screenshot(); await t.finger.slide(at, [at[0] + 60, at[1]], 6); await t.finger.up(); }
    await t.wait(1300); const now = await state(), d = await differ(before, await t.page.screenshot()), h = await differ(before, held);
    r.ok(`${wide ? 'mouse' : 'finger'}, ${s}, held for ${long} ms: as before`, d.group < 5 && d.share < 0.001 && now.startsWith(s), `at most ${d.most} of 255 apart, ${d.group} together${d.at ? ' at ' + d.at : ''}; while held ${(h.share * 100).toFixed(1)} percent were otherwise`);
  }
  if (t.errors.length) r.ok('no errors', false, t.errors); await t.ctx.close();
}
await b.close(); r.end(); process.exit();
