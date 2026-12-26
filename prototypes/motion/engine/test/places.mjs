// The exact numbers of BUILD.md, Pages 1: heading and sentence, the light page above the bar, the size of the necklace, how far a touched part travels. usage: URL=... [WINDOWS="390x664 1440x900"] node test/places.mjs
import { chromium, phone } from './lib.mjs';
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 55000 * (process.env.LONG ?? 1)).unref();
const b = await chromium.launch(), PAGES = ['boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal'];
const HELD = { boutique: [438, 885], custom: [727, 932], brides: [450, 460], methodology: [775, 357], heritage: [102, 535], maison: [450, 112], journal: [567, 735] };      // px of the picture
const RING = 0.887;      // so much of the picture's width the necklace takes, from its outermost flower on the left to that on the right (standins/private/parts.json)
// 390 x 664 and 412 x 783 are what the browsers of real phones leave of their screens
const WINDOWS = process.env.WINDOWS?.split(' ').map((v) => v.split('x').map(Number)) ?? [[390, 844], [390, 664], [412, 783], [360, 640], [430, 932], [1440, 900]];
for (const [w, h] of WINDOWS) {
  const t = await phone(b, { w, h }); const at = {};
  for (const p of ['home', ...PAGES]) {
    await t.page.evaluate((p) => { location.hash = '#/' + p; }, p); await t.wait(150);
    at[p] = await t.page.evaluate(() => { const q = document.querySelector('[data-page]:not([hidden])'), r = (e) => { const b = e?.getBoundingClientRect(); return b && [b.left, b.top, b.width, b.height].map((n) => Math.round(n * 10) / 10); }, dock = document.querySelector('.dock');
      return { h1: r(q.querySelector('h1')), size: getComputedStyle(q.querySelector('h1')).fontSize, sub: r(q.querySelector('.words .sub')), pic: r(document.querySelector('.ground > .picture')), edge: document.querySelector('.ground').getBoundingClientRect().bottom, low: innerWidth < 900 ? dock.getBoundingClientRect().top : innerHeight }; });
  }
  const spot = (p, [x, y]) => { const [l, t, W, H] = at[p].pic; return [l + (x / 900) * W, t + (y / 1206) * H]; };
  console.log(`\n${w} x ${h}`);
  console.log('  heading left, top, size:', [...new Set(Object.values(at).map((a) => `${a.h1[0]}, ${a.h1[1]}, ${a.size}`))].join(' | '), '  sentence top:', [...new Set(PAGES.map((p) => at[p].sub?.[1]))].join(' | '));
  console.log('  light page above the bar:', PAGES.map((p) => `${p} ${Math.round(at[p].low - at[p].edge)}`).join(', '), '  on home:', Math.round(at.home.low - at.home.edge));
  console.log('  the necklace itself, px wide (part of the window):', ['home', ...PAGES].map((p) => `${p} ${Math.round(at[p].pic[2] * RING)} (${(at[p].pic[2] * RING / w).toFixed(2)})`).join(', '));
  console.log('  necklace against home:', PAGES.map((p) => `${p} ${(at[p].pic[2] / at.home.pic[2]).toFixed(3)}`).join(', '));
  console.log('  the same spot of the picture travels, px:', PAGES.map((p) => `${p} ${Math.round(Math.hypot(...spot('home', HELD[p]).map((v, i) => v - spot(p, HELD[p])[i])))}`).join(', '));
  await t.ctx.close();
}
await b.close(); process.exit(0);
