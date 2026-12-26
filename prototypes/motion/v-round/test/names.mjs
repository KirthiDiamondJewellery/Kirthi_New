// Does the name of a held part always come, and how late? A fresh page each time, the finger rests for a second. usage: node test/names.mjs [--n 16] [--cpu 1]
import { chromium, phone, opt } from './lib.mjs';
const n = +opt('n', 16), cpu = +opt('cpu', 1), parts = ['methodology', 'heritage', 'journal', 'boutique', 'custom', 'maison', 'brides'], out = [];
setTimeout(() => { console.log('TIMED OUT after', out.length); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const b = await chromium.launch();
for (let i = 0; i < n; i++) {
  const t = await phone(b, { cpu }), part = parts[i % parts.length], p = await t.at(part);
  await t.page.evaluate(() => {
    const m = (window.__m = { down: null, heard: null, name: null, frames: [] }), cap = document.querySelector('[data-pn-title]');
    addEventListener('pointerdown', (e) => { m.down = e.timeStamp; m.heard = performance.now(); const f = (x) => { if (m.name === null) m.frames.push(performance.now()); if (performance.now() - m.down < 900) requestAnimationFrame(f); }; requestAnimationFrame(f); }, true);
    new MutationObserver(() => { m.name ??= performance.now(); }).observe(cap, { childList: true, characterData: true, subtree: true });
  });
  await t.finger.down(...p); await t.wait(1000);
  const m = await t.page.evaluate(() => { const m = window.__m, r = Math.round; return { heard: r(m.heard - m.down), name: m.name === null ? null : r(m.name - m.down), longest: r(Math.max(0, ...m.frames.map((f, i, a) => f - (i ? a[i - 1] : m.heard)))), title: document.querySelector('[data-pn-title]').textContent }; });
  out.push(m); await t.finger.up(); await t.ctx.close();
}
const lost = out.filter((m) => m.name === null), s = out.filter((m) => m.name !== null).map((m) => m.name).sort((a, c) => a - c);
console.log(`${n} fresh pages: names lost ${lost.length}; ms from the finger's landing to the name: least ${s[0]}, middle ${s[s.length >> 1]}, most ${s.at(-1)}`);
console.log('later than 200 ms (heard after, name after, longest frame):', JSON.stringify(out.filter((m) => m.name === null || m.name > 200)));
await b.close(); process.exit(0);
