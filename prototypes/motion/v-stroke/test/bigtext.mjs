// Text enlarged alone, as a phone's own text size or a browser's "text only" does it: does anything run out of the window, do two texts lie on one another, do the words lie on the necklace more than at normal size?
//   URL=... node test/bigtext.mjs [--text 2] [--w 390] [--h 844] [--pages home,boutique,...] [--out film/big]      With --out also a picture of every page in full. A phone zoomed by its browser to 200 percent: --text 1 --w 195 --h 422
import { chromium, phone, opt, report } from './lib.mjs';
const f = +opt('text', 2), w = +opt('w', 390), h = +opt('h', 844), out = opt('out', ''), all = opt('pages', 'home,boutique,custom,brides,methodology,heritage,maison,journal,piece,article,menu,enquire').split(',');
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const { ok, end } = report(), b = await chromium.launch(), go = async (t, p) => { await t.page.evaluate((n) => { location.hash = '#/' + n; }, p); await t.wait(700); };
// How far the words reach over the necklace, px. Only where it stands below them, not beside them. A version may put it behind the words: then one line more is no fault (the room for a second line of the sentence)
const reach = (t) => t.page.evaluate(() => {
  const words = document.querySelector('[data-page]:not([hidden]) .words'), frame = document.querySelector('[data-page]:not([hidden]) .frame'); if (!words || !frame || innerWidth >= 900) return 0;
  const box = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); }, q = frame.getBoundingClientRect(), r = [...words.children].map(box);
  return r.every((x) => x.right < q.left) ? 0 : Math.max(0, Math.max(...r.map((x) => x.bottom)) - q.top - (56 / 1206) * q.height);
});
const usual = {}, n = await phone(b, { w, h, text: 1 }); for (const p of all) if (!/piece|article|menu|enquire/.test(p)) { await go(n, p); usual[p] = await reach(n); } await n.ctx.close();
const t = await phone(b, { w, h, text: f });
for (const p of all) {
  if (p === 'menu') { await go(t, 'home'); await t.page.evaluate(() => document.querySelector('[data-open="menu"]').click()); await t.wait(700); }
  else if (p === 'enquire') { await t.page.keyboard.press('Escape'); await t.wait(500); await t.page.evaluate(() => document.querySelector('.dock [data-open="enquire"]').click()); await t.wait(700); }
  else await go(t, p);
  const bad = await t.page.evaluate(() => {
    const seen = (el) => el.getClientRects().length && getComputedStyle(el).visibility === 'visible' && !el.closest('[inert]'), found = [], name = (s) => s.trim().replace(/\s+/g, ' ').slice(0, 34), bar = (el) => el.closest('.bar.top, .dock'), texts = [];
    const walk = document.createTreeWalker(document.querySelector('dialog[open]') ?? document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode, el = n.parentElement; if (!n.data.trim() || !el || !seen(el) || el.closest('.vh, script, style')) continue;
      let up = el; while (up && !(/auto|scroll/.test(getComputedStyle(up).overflowX) && up.scrollWidth > up.clientWidth)) up = up.parentElement; if (up) continue;      // it can be brought into the window: a row of cards, a table
      const r = document.createRange(); r.selectNodeContents(n);
      for (const q of r.getClientRects()) { if (q.right > innerWidth + 1 || q.left < -1) found.push(`runs out of the window: "${name(n.data)}" to ${Math.round(q.right)}`); texts.push([q, n, el]); }
    }
    // The bars that stay lie over the page by design, so they are only compared with themselves
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
      const [a, na, ea] = texts[i], [c, nc, ec] = texts[j]; if (na === nc || bar(ea) !== bar(ec)) continue;
      const x = Math.min(a.right, c.right) - Math.max(a.left, c.left), y = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top); if (x > 2 && y > 0.3 * Math.min(a.height, c.height)) found.push(`on one another: "${name(na.data)}" and "${name(nc.data)}"`);
    }
    // The word beside a button that stands in the same corner of the window: the button's whole box counts, not only its text
    const word = document.createRange(), menu = document.querySelector('.menu-btn'); word.selectNodeContents(menu); const m = word.getBoundingClientRect();
    if (seen(menu)) for (const el of document.querySelectorAll('.dock .btn')) { const q = el.getBoundingClientRect(); if (seen(el) && q.right > m.left - 4 && q.left < m.right && q.bottom > m.top && q.top < m.bottom) found.push(`the button "${name(el.innerText)}" lies on "${name(menu.innerText)}"`); }
    return [...new Set(found)];
  });
  if (p in usual) { const now = await reach(t); if (now > (usual[p] > 0 ? usual[p] + 32 : 1)) bad.push(`the words reach ${Math.round(now)} px into the necklace, at normal size ${Math.round(usual[p])}`); }
  ok(`${p} at ${w} x ${h}, text x ${f}`, !bad.length, bad.slice(0, 6));
  if (out) await t.page.screenshot({ path: `${out}-${p}.png`, fullPage: !/menu|enquire/.test(p) });
}
ok('no errors', !t.errors.length, t.errors.slice(0, 2)); await b.close(); process.exit(end() ? 1 : 0);
