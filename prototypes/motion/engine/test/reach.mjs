// When the head of the stroke is under the beginning, the middle and the end of each page's heading, ms after its start, at its own pace. For whoever lets it write or uncover the words: BUILD.md wants the heading readable 350 ms
// after the lift. usage: URL=http://localhost:4300/example.html node test/reach.mjs [ms: how long the head takes, instead of its own]
import { chromium, phone } from './lib.mjs';
const b = await chromium.launch(), ms = +process.argv[2] || undefined;
for (const size of [{ w: 390, h: 844 }, { w: 1440, h: 900, wide: true }]) {
  const t = await phone(b, { ...size }); console.log(size.w + ' x ' + size.h);
  for (const s of ['boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal']) {
    await t.page.evaluate((s) => { location.hash = '#/' + s; }, s); await t.wait(700);
    console.log('  ' + s.padEnd(12) + (await t.page.evaluate(([state, ms]) => { const page = document.querySelector('[data-page]:not([hidden])'), title = page.querySelector('h1'), r = document.createRange(); r.selectNodeContents(title); const c = [...r.getClientRects()].at(-1), line = window.__gold.stroke({ state, box: page.querySelector('.frame'), title, ...(ms && { ms }) }), out = [0, 0.5, 1].map((u) => Math.round(line.passes([c.left + c.width * u, c.bottom], true))); out.push('all of it ' + Math.round(line.when(1))); line.clear(); return out.join('  '); }, [s, ms])));
  }
  await t.ctx.close();
}
await b.close();
