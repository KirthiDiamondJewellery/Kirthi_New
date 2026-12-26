// The contrast of every text against what really lies under it: every page with entries and empty, the open menu, the enquiry sheet before and after sending, the viewer. Needs 4.5, large text 3.
// Usage: node contrast.mjs [http://localhost:4300/plain.html ...] [--w 390]
// The head of a page has no colour of its own: under it lies the one dark ground, which is not its parent. That is asked for by name. On a wide screen the buttons of the dock
// lie in the header, which has the same colour.
// The menu's dark is painted as a gradient from one colour to the same colour, so that it can end one pixel above its gold edge. That is read too.
// An exception, on purpose: text on a photograph (.slot::after) is not text of the document and is not measured. It is only in the preview.
import { createRequire } from 'node:module'; import path from 'node:path';
const { chromium } = createRequire('/home/user/kirthi_new/')('playwright'), args = process.argv.slice(2), urls = args.filter((a) => /^https?:/.test(a)), w = args.includes('--w') ? +args[args.indexOf('--w') + 1] : 390;
const b = await chromium.launch(); let bad = 0;
for (const url of urls.length ? urls : ['http://localhost:4300/plain.html']) {
  const p = await b.newPage({ viewport: { width: w, height: w < 900 ? 800 : 900 } }), k = path.basename(url, '.html'); let count = 0;
  await p.goto(url); await p.waitForFunction(() => window.__stones !== undefined); await p.waitForTimeout(1600);
  const scan = async (label) => { const [n, out] = await p.evaluate((label) => {
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const parse = (c) => { const m = c.match(/[\d.]+/g).map(Number); if (c.startsWith('color(srgb')) return [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1]; return [m[0], m[1], m[2], m[3] ?? 1]; };
    const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3])), ground = parse(getComputedStyle(document.querySelector('.ground')).backgroundColor);
    const bgOf = (el) => { const stack = []; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e), even = [...new Set(s.backgroundImage.match(/rgba?\([^)]*\)/g) ?? [])], c = parse(s.backgroundImage.startsWith('linear-gradient') && even.length === 1 ? even[0] : s.backgroundColor); if (c[3] > 0) stack.push(c); if (c[3] >= 0.99) break; if (e.matches('.head') || (e.matches('.dock') && innerWidth >= 900)) { stack.push(ground); break; } } let base = [255, 255, 255]; for (const c of stack.reverse()) base = over(c, base); return base; };
    const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), seen = new Set();
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const el = n.parentElement; if (!n.textContent.trim() || seen.has(el) || !el.checkVisibility?.({ checkVisibilityCSS: true }) || el.closest('[hidden], script, style')) continue; seen.add(el);
      if (el.closest('dialog:not([open]), [aria-hidden="true"]')) continue;
      const cs = getComputedStyle(el), bg = bgOf(el), fg = over(parse(cs.color), bg), [l1, l2] = [lum(fg), lum(bg)].sort((x, y) => y - x), ratio = (l1 + 0.05) / (l2 + 0.05);
      const size = parseFloat(cs.fontSize), large = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700);
      if (ratio < (large ? 3 : 4.5)) out.push(`${label}: ${ratio.toFixed(2)} ${Math.round(size)}px "${n.textContent.trim().slice(0, 40)}"`);
    }
    return [seen.size, out];
  }, label); count += n; return out; };
  let found = [];
  for (const fill of ['filled', 'empty']) for (const name of ['home', 'boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal', 'piece', 'article']) { await p.evaluate(([n, f]) => { document.documentElement.dataset.fill = f; location.hash = '#/' + n; }, [name, fill]); await p.waitForTimeout(250); found.push(...await scan(`${name} ${fill}`)); }
  await p.evaluate(() => { document.documentElement.dataset.fill = 'filled'; location.hash = '#/home'; }); await p.waitForTimeout(400);
  await p.locator('[data-open="menu"]').first().click(); await p.waitForTimeout(600); found.push(...await scan('menu')); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.locator('[data-open="enquire"]:visible').first().click(); await p.waitForTimeout(700); found.push(...await scan('sheet'));
  await p.fill('#enquire [name="name"]', 'Test Visitor'); await p.fill('#enquire [name="phone"]', '+91 90000 00000'); await p.locator('#enquire button[type="submit"]').click(); await p.waitForTimeout(500); found.push(...await scan('sent')); await p.locator('#enquire .thanks [data-close]').click(); await p.waitForTimeout(500);
  await p.evaluate(() => { location.hash = '#/piece'; }); await p.waitForTimeout(400); await p.locator('[data-page="piece"] .gallery .slot').first().click(); await p.waitForTimeout(600); found.push(...await scan('viewer'));
  found = [...new Set(found)]; bad += found.length; console.log(k, found.length ? '\n  ' + found.slice(0, 14).join('\n  ') : `all ${count} texts meet AA at ${w} px`); await p.close();
}
await b.close(); process.exit(bad ? 1 : 0);
