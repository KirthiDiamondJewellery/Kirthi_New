// Touches while the page is busy: its own work is blocked for a while, beginning at some moment of the touch. A swipe or a flick must never open a page, a tap always. usage: URL=... node test/busy.mjs [--cpu 1]
import { chromium, phone, report, opt } from './lib.mjs';
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const r = report(), b = await chromium.launch(), t = await phone(b, { cpu: +opt('cpu', 1) }), wrong = [], heard = [];
await t.page.evaluate(() => { window.__log = []; window.__at = [0, 0]; addEventListener('pointerdown', (e) => (__at[0] = e.timeStamp), true); addEventListener('pointerup', (e) => (__at[1] = e.timeStamp), true); for (const k of ['pointerdown', 'pointercancel', 'pointerup', 'click']) addEventListener(k, () => __log.push(k.replace('pointer', '')), true); });
const block = (after, ms) => t.page.evaluate(([a, m]) => { setTimeout(() => { const e = performance.now() + m; while (performance.now() < e); }, a); }, [after, ms]);
const home = async () => { await t.page.evaluate(() => { if (location.hash !== '#/home' && location.hash) location.hash = '#/home'; scrollTo(0, 0); __log.length = 0; }); await t.wait(120); };
// lasts: a flick has to be over after so many ms, by the finger's own clock. A crowded machine may hold up the finger itself: then it has rested on a part, which opens it, and it is done once more
const one = async (kind, part, after, ms, touch, want, lasts = 1e4, again = 6) => { await home(); const p = await t.at(part); block(after, ms).catch(() => {}); await touch(p); await t.wait(ms + 350); const [v, y, log, took] = await t.page.evaluate(() => [document.documentElement.dataset.view, Math.round(scrollY), __log.join(' '), Math.round(__at[1] - __at[0])]);
  if (took > lasts && again) return one(kind, part, after, ms, touch, want, lasts, again - 1);
  heard.push(`${kind} ${after}/${ms}: ${log} -> ${v} ${y}`); if (v !== (want ? part : 'home')) wrong.push(`${kind}, blocked for ${ms} ms after ${after}: ${v} (${log}, ${took} ms)`); };
for (const [after, ms] of [[0, 0], [0, 150], [0, 400], [30, 150], [30, 400], [80, 250], [120, 300]]) {
  await one('swipe up', 'boutique', after, ms, async ([x, y]) => { t.finger.down(x, y); await t.finger.sleep(20); await t.finger.slide([x, y], [x + 8, y - 252], 14); await t.finger.up(); });
  await one('quick swipe', 'journal', after, ms, async ([x, y]) => { t.finger.down(x, y); await t.finger.sleep(8); await t.finger.slide([x, y], [x + 4, y - 160], 4, 10); await t.finger.up(); });
  await one('swipe down', 'heritage', after, ms, async ([x, y]) => { t.finger.down(x, y); await t.finger.sleep(20); await t.finger.slide([x, y], [x - 6, y + 180], 10); await t.finger.up(); });
  await one('flick', 'heritage', after, ms, async ([x, y]) => { t.finger.down(x, y); await t.finger.sleep(16); await t.finger.slide([x, y], [x + 144, y + 6], 6, 12); await t.finger.up(); }, false, 180);
  await one('tap', 'custom', after, ms, ([x, y]) => t.finger.tap(x, y), true);
}
r.ok('35 touches on a busy page: swipes and flicks open nothing, taps open', !wrong.length, wrong); if (process.argv.includes('--log')) console.log(heard.join('\n'));
const twice = []; for (const gap of [200, 400]) { await home(); const p = await t.at('boutique'); await t.finger.tap(...p); await t.wait(gap - 170); block(0, 500).catch(() => {}); await t.wait(100); await t.finger.tap(...p); await t.wait(1300); twice.push(await t.view()); }
r.ok('a second tap on the same place, heard half a second late, changes nothing', twice.join() === 'boutique,boutique', twice);
if (t.errors.length) r.ok('no errors', false, t.errors); await b.close(); r.end(); process.exit();
