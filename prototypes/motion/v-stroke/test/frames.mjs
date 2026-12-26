// Where the necklace stands, in CSS px: usage: URL=... node test/frames.mjs [page ...]      For the table in ENGINE.md, and for a version's own places
import { chromium, phone } from './lib.mjs';
const b = await chromium.launch(), pages = process.argv.slice(2).length ? process.argv.slice(2) : ['home', 'boutique'];
for (const [w, h] of [[390, 844], [360, 640], [1440, 900]]) for (const p of pages) {
  const t = await phone(b, { w, h, wide: w >= 900, start: '#/' + p });
  console.log(`${w} x ${h} ${p}: ` + await t.page.evaluate(() => {
    const page = document.querySelector('[data-page]:not([hidden])'), f = page.querySelector('.frame').getBoundingClientRect(), n = (x) => x.toFixed(0), k = f.width / 900, t = page.querySelector('.words h1').getBoundingClientRect(), s = page.querySelector('.words .sub')?.getBoundingClientRect(), e = document.querySelector('.ground').getBoundingClientRect().bottom, bar = innerWidth < 900 ? document.querySelector('.dock').offsetHeight : 0;
    return `frame ${n(f.left)}, ${n(f.top)}, ${n(f.width)} x ${n(f.height)} · 1 px of the picture = ${k.toFixed(4)} CSS px · middle of the ring ${n(f.left + 450.5 * k)}, ${n(f.top + 468.5 * k)} · heading ${n(t.top)} to ${n(t.bottom)}${s ? `, sentence to ${n(s.bottom)}` : ''} · edge ${n(e)}, light above the bar ${n(innerHeight - bar - e)}`;
  }));
  await t.ctx.close();
}
await b.close(); process.exit();
