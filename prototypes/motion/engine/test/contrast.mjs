// Contrast of every text on every page, with entries and empty, against what really lies under it (under a head: the dark ground). Needs 4.5, large text 3. usage: URL=... node test/contrast.mjs
import { chromium, phone, report, opt } from './lib.mjs';
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 55000 * (process.env.LONG ?? 1)).unref();
const r = report(), b = await chromium.launch(), t = await phone(b, { w: +opt('w', 390), h: +opt('h', 844) }), bad = new Map(); let n = 0;
for (const fill of ['filled', 'empty']) for (const p of ['home', 'boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal', 'piece', 'article']) {
  await t.page.evaluate(([p, f]) => { document.documentElement.dataset.fill = f; location.hash = '#/' + p; }, [p, fill]); await t.wait(200);
  const out = await t.page.evaluate(() => {
    const num = (c) => { const m = c.match(/[\d.]+/g).map(Number); return c.startsWith('color(srgb') ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1]; }, over = (a, u) => [0, 1, 2].map((i) => a[i] * a[3] + u[i] * (1 - a[3]));
    const lum = (c) => { const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }, ground = num(getComputedStyle(document.querySelector('.ground')).backgroundColor);
    const under = (el) => { const s = []; for (let e = el; e; e = e.parentElement) { const c = num(getComputedStyle(e).backgroundColor); if (c[3] > 0) s.push(c); if (c[3] > 0.99) break; if (e.matches('.head')) { s.push(ground); break; } } return s.reverse().reduce((u, c) => over(c, u), [255, 255, 255]); };
    const res = []; let n = 0; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const el = w.currentNode.parentElement; if (!w.currentNode.textContent.trim() || !el.getClientRects().length || el.closest('script, style, dialog:not([open])') || getComputedStyle(el).visibility === 'hidden') continue; n++;
      const s = getComputedStyle(el), u = under(el), c = over(num(s.color), u), [a, b] = [lum(c), lum(u)].sort((x, y) => y - x), k = (a + 0.05) / (b + 0.05), size = parseFloat(s.fontSize), need = size >= 24 || (size >= 18.66 && s.fontWeight >= 700) ? 3 : 4.5; if (k < need) res.push(`${k.toFixed(2)} ${el.tagName.toLowerCase()}.${el.className} "${w.currentNode.textContent.trim().slice(0, 40)}"`); }
    return [n, res]; });
  n += out[0]; for (const o of out[1]) bad.set(o, p);
}
r.ok(`${n} texts have enough contrast`, !bad.size, [...bad].slice(0, 12)); await b.close(); r.end(); process.exit();
