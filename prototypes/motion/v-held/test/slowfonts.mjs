// The typefaces come late (1.5 s): is everything measured again when they are there? What is measured is compared with a page that had them from the beginning.
import { createRequire } from 'node:module'; const { chromium } = createRequire('/home/user/kirthi_new/')('playwright');
const b = await chromium.launch(), out = {};
for (const late of [0, 1500]) for (const [w, h, hash] of [[320, 568, '#/methodology'], [360, 640, '#/article'], [390, 844, '#/home'], [1440, 900, '#/custom']]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 900, hasTouch: w < 900 }), p = await c.newPage(); let errors = 0; p.on('pageerror', () => errors++);
  await p.addInitScript(() => { try { sessionStorage.visit = 1; } catch {} });
  if (late) await p.route('**/*.woff2', async (r) => { await new Promise((ok) => setTimeout(ok, late)); r.continue(); });
  await p.goto((process.env.URL ?? 'http://localhost:4300/plain.html') + hash); await p.waitForFunction(() => window.__stones); const see = () => p.evaluate(() => { const h1 = document.querySelector('[data-page]:not([hidden]) h1'), r = h1.getBoundingClientRect(), n = document.querySelector('.ground > .picture').getBoundingClientRect(); return [h1.style.getPropertyValue('--fit') || '1', getComputedStyle(h1).fontSize, r.width.toFixed(1), r.height.toFixed(1), n.top.toFixed(1), n.width.toFixed(1), document.documentElement.scrollWidth <= innerWidth].join(' '); });
  const early = await see(); await p.waitForTimeout(late ? 2600 : 600); const end = await see(), key = w + hash; if (late) console.log(key.padEnd(18), out[key] === end ? 'same' : 'DIFFERS', '| fonts at once:', out[key], '| late, before they came:', early, '| after:', end, '| errors', errors); else out[key] = end; await c.close();
}
await b.close();
