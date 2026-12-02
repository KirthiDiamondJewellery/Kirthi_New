// Measures text contrast in each built direction, on every page and in the open menu and sheet.
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(new URL(import.meta.url).pathname);
const b = await chromium.launch(); let bad = 0;
for (const k of ['a', 'b', 'c', 'd'].filter((k) => fs.existsSync(path.join(here, `${k}.html`)))) {
  const p = await b.newPage({ viewport: { width: 390, height: 800 } });
  await p.goto('file://' + path.join(here, `${k}.html`));
  const scan = (label) => p.evaluate((label) => {
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const parse = (c) => { const m = c.match(/[\d.]+/g).map(Number); if (c.startsWith('color(srgb')) return [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1]; return [m[0], m[1], m[2], m[3] ?? 1]; };
    const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3]));
    const bgOf = (el) => { const stack = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] >= 0.99) break; } } let base = [255, 255, 255]; for (const c of stack.reverse()) base = over(c, base); return base; };
    const out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const el = n.parentElement; if (!n.textContent.trim() || seen.has(el) || !el.checkVisibility?.() || el.closest('[hidden], script, style')) continue; seen.add(el);
      if (el.closest('dialog:not([open]), [aria-hidden="true"]')) continue;
      const cs = getComputedStyle(el); const fg = over(parse(cs.color), bgOf(el)); const bg = bgOf(el);
      const [l1, l2] = [lum(fg), lum(bg)].sort((x, y) => y - x); const ratio = (l1 + 0.05) / (l2 + 0.05);
      const size = parseFloat(cs.fontSize); const large = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700);
      if (ratio < (large ? 3 : 4.5)) out.push(`${label}: ${ratio.toFixed(2)} ${Math.round(size)}px "${n.textContent.trim().slice(0, 40)}"`);
    }
    return out;
  }, label);
  let found = [];
  for (const name of ['home', 'boutique', 'brides', 'methodology', 'heritage', 'maison', 'journal', 'piece', 'article']) { await p.evaluate((n) => { location.hash = '#/' + n; }, name); await p.waitForTimeout(2600); found.push(...await scan(name)); }
  await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForTimeout(500);
  await p.locator('[data-open="menu"]').first().click(); await p.waitForTimeout(900); found.push(...await scan('menu')); await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  await p.locator('[data-open="enquire"]:visible').first().click(); await p.waitForTimeout(900); found.push(...await scan('sheet'));
  found = [...new Set(found)]; bad += found.length; console.log(k, found.length ? '\n  ' + found.slice(0, 14).join('\n  ') : 'all text meets AA'); await p.close();
}
await b.close(); process.exit(bad ? 1 : 0);
