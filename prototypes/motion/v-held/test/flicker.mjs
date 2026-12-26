// Swipes that begin on the necklace: how many of them let a name flash up, or open a page? usage: node test/flicker.mjs [--n 30] [--cpu 1]
import { chromium, phone, opt } from './lib.mjs';
const n = +opt('n', 30), cpu = +opt('cpu', 1); let done = 0; const named = [], opened = [];
setTimeout(() => { console.log(`stopped after ${done}: named ${named.length}, opened ${opened.length}`); process.exit(0); }, 54000).unref();
const b = await chromium.launch(), t = await phone(b, { cpu }), parts = ['boutique', 'heritage', 'journal', 'methodology', 'maison', 'brides'], places = {};
for (const p of parts) places[p] = await t.at(p);
await t.page.evaluate(() => { window.__n = 0; const cap = document.querySelector('[data-pn-title]'); new MutationObserver(() => { if (!cap.textContent.startsWith('Choose')) window.__n++; }).observe(cap, { childList: true, characterData: true, subtree: true }); });
for (; done < n; done++) {
  const p = places[parts[done % parts.length]], rest = [0, 20, 40, 60][done % 4], block = [0, 0, 120, 250, 400][done % 5], up = done % 3 ? -1 : 1;
  if (block) t.page.evaluate((ms) => setTimeout(() => { const end = performance.now() + ms; while (performance.now() < end); }, 0), block).catch(() => {});
  if (block) await t.finger.sleep(15);
  const before = await (block ? 0 : t.page.evaluate(() => window.__n)); void before;
  t.finger.down(...p); await t.finger.sleep(rest); await t.finger.slide(p, [p[0] + 6, p[1] + up * 180], 11); await t.finger.up(); await t.wait(700);
  const [k, view] = await t.page.evaluate(() => { const k = window.__n; window.__n = 0; scrollTo(0, 0); return [k, document.documentElement.dataset.view]; });
  if (k) named.push({ i: done, rest, block }); if (view !== 'home') { opened.push({ i: done, rest, block }); await t.page.goBack(); await t.wait(700); }
  await t.wait(250);
}
console.log(`${done} swipes: named ${named.length}, opened ${opened.length}`, JSON.stringify(named)); await b.close(); process.exit(0);
