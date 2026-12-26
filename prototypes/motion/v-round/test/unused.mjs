// Which style rules match nothing in the document? usage: URL=... node test/unused.mjs [text that only the block in question contains]
import { chromium, phone } from './lib.mjs';
setTimeout(() => process.exit(2), 40000).unref();
const b = await chromium.launch(), t = await phone(b);
const out = await t.page.evaluate(() => { const res = [];
  const walk = (rules, media, n) => { for (const r of rules) { if (r.cssRules && !r.selectorText) { walk(r.cssRules, r.conditionText ?? r.name ?? '', n); continue; } if (!r.selectorText) continue;
    const dead = r.selectorText.split(/,(?![^(]*\))/).map((s) => s.trim()).filter((s) => { const q = s.replace(/::[\w-]+(\([^)]*\))?/g, '').replace(/:(hover|active|focus-visible|focus-within|focus|visited|checked|disabled|target|open)\b/g, '').replace(/^:root:not\(\[data-fill="empty"\]\)/, ':root') || '*'; try { return !document.querySelector(q); } catch { return false; } });
    if (dead.length) res.push([n, media, dead.join(', '), dead.length === r.selectorText.split(/,(?![^(]*\))/).length ? 'ALL' : 'part']); } };
  [...document.styleSheets].forEach((s, n) => walk(s.cssRules, '', n)); return res; });
for (const [n, m, d, all] of out) console.log(n, all, m ? `@${m}` : '', d.slice(0, 200)); await b.close(); process.exit(0);
