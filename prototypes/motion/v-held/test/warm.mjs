// The first touch of somebody who comes again: does it get shorter when the canvas has been shown, or a press has been drawn, before? usage: node test/warm.mjs [--n 5] [--cpu 1]
import { chromium, phone, opt } from './lib.mjs';
const n = +opt('n', 5), cpu = +opt('cpu', 1), all = {}; const mid = (l) => [...l].sort((a, c) => a - c)[l.length >> 1];
const print = () => { for (const [k, l] of Object.entries(all)) console.log(k.padEnd(22), 'middle', mid(l), ' all', l.join(' ')); };
setTimeout(() => { print(); process.exit(0); }, 55000).unref();
const ways = opt('only', '') ? { 'as it is': null } : {
  'as it is': null,
  'shown for one frame': () => new Promise((ok) => { const h = document.querySelector('.ground > .picture'); h.setAttribute('data-pieces', ''); requestAnimationFrame(() => requestAnimationFrame(() => { h.removeAttribute('data-pieces'); ok(); })); }),
  'a press drawn before': () => new Promise((ok) => { __stones.press('journal', null, 'cut'); requestAnimationFrame(() => requestAnimationFrame(() => { __stones.press(null, null, 'cut'); setTimeout(ok, 100); })); }),
};
const b = await chromium.launch();
for (let i = 0; i < n; i++) for (const [k, warm] of Object.entries(ways)) {
  const t = await phone(b, { cpu }), p = await t.at('methodology'); if (warm) await t.page.evaluate(warm); await t.wait(250);
  await t.page.evaluate(() => { window.__f = []; addEventListener('pointerdown', (e) => { const f = () => { __f.push(performance.now() - e.timeStamp); if (__f.length < 10) requestAnimationFrame(f); }; requestAnimationFrame(f); }, { capture: true, once: true }); });
  await t.finger.down(...p); await t.wait(350); const f = await t.page.evaluate(() => __f.map(Math.round)); (all[k] ??= []).push(Math.max(...f.map((x, j) => x - (f[j - 1] ?? 0)))); await t.finger.up(); await t.ctx.close();
}
print(); await b.close(); process.exit(0);
