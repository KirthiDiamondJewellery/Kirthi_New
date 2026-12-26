// By keyboard, through the menu, by an address and with less motion nothing may move: is the page finished in the first frame that is shown after it was asked for? What the canvas shows in that frame is compared with
// what it shows a second later, point by point, and so are the places of the necklace and of the edge. usage: node test/atonce.mjs [--wide]
import { chromium, phone, report, opt } from './lib.mjs';
const PARTS = ['boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal'], wide = opt('wide', false), b = await chromium.launch(), r = report();
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const listen = () => {
  const $ = (q) => document.querySelector(q), look = () => {
    const c = $('.ground > .picture > .pieces'), o = new OffscreenCanvas(c.width, c.height).getContext('2d', { willReadFrequently: true }); o.drawImage(c, 0, 0); const p = $('.ground > .picture').getBoundingClientRect(), words = $('[data-page]:not([hidden]) .words h1');
    return { points: o.getImageData(0, 0, c.width, c.height).data, at: [p.left, p.top, p.width, $('.ground').getBoundingClientRect().bottom], word: +getComputedStyle(words).opacity };
  };
  // The page says "page" in the middle of a change. When that is through, the stones have asked for their frame: this one comes right after it, before anything is shown
  addEventListener('page', () => queueMicrotask(() => requestAnimationFrame(() => (window.__first = look()))));
  // At rest the canvas is not drawn again, and what it has shown is gone: so it is asked to draw once more, exactly as fine as before: a thousandth of a px more, and points at the edges of the stones flip
  let width = $('.ground > .picture').getBoundingClientRect().width; const stones = window.__stones, size = stones.size; stones.size = (w, ...more) => size((width = w), ...more);      // a version that shows the necklace nearer on a page asks for more
  window.__compare = () => {
    // Its points lie where they lay: on a page that shows the necklace nearer it would otherwise be laid anew on the points of the screen, by a fraction of one
    const host = $('.ground > .picture'); host.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0 }); size(width); delete host.getBoundingClientRect;
    const a = window.__first, z = look(), k = (d, i, c) => (c === 3 ? d[i + 3] : (d[i + c] * d[i + 3]) / 255); if (!a) return null; window.__first = null;      // k: as it is seen. A point that is all but clear may have any colour
    let off = 0, seen = 0; if (a.points.length === z.points.length) for (let i = 0; i < z.points.length; i += 4) { if (z.points[i + 3] > 40) seen++; if (Math.max(...[0, 1, 2, 3].map((c) => Math.abs(k(a.points, i, c) - k(z.points, i, c)))) > 24) off++; } else off = 1e9;
    return { off, seen, moved: Math.max(...a.at.map((v, k) => Math.abs(v - z.at[k]))), word: a.word };
  };
};
const LIT = { keyboard: 1, address: 1, menu: 0, 'less motion': 0.6 };      // how strong the heading is in the first frame. Menu: its name is still on its way from the list to the heading. Less motion: it clears in 150 ms
const fine = (d, how) => d && d.seen > 2000 && d.off < 20 && d.moved < 0.6 && Math.abs(d.word - LIT[how]) < 0.02;
for (const how of ['keyboard', 'address', 'menu', 'less motion']) {
  const t = await phone(b, { ...(wide ? { wide: true, w: 1440, h: 900 } : {}), reduced: how === 'less motion' }); await t.page.evaluate(listen); const bad = []; let n = 0;
  for (const p of PARTS) {
    if (how === 'keyboard') { await t.page.keyboard.press('Shift'); await t.page.focus(`.pn-dot[data-s="${p}"]`); await t.page.keyboard.press('Enter'); }
    else if (how === 'address') await t.page.evaluate((p) => { location.hash = '#/' + p; }, p);
    else if (how === 'menu') { await t.finger.tap(...(await t.mid('[data-open="menu"]'))); await t.wait(500); await t.finger.tap(...(await t.mid(`#menu a[href="#/${p}"]`)), 40); }
    else { const at = await t.at(p); if (wide) { await t.page.mouse.move(...at); await t.page.mouse.click(...at); } else await t.finger.tap(...at); }
    await t.wait(800); const d = await t.page.evaluate(() => window.__compare()); n++; if (!fine(d, how) || (await t.view()) !== p) bad.push([p, d]);
    await t.page.evaluate(() => { location.hash = '#/'; }); await t.wait(500); const h = await t.page.evaluate(() => { const d = window.__first; window.__first = null; return !!d; }); if (!h) bad.push([p, 'home said nothing']); await t.wait(120);
  }
  r.ok(`${how}: ${n} pages, finished in the first frame`, !bad.length, bad.length ? bad : ''); if (t.errors.length) r.ok('no errors', false, t.errors); await t.ctx.close();
}
await b.close(); r.end(); process.exit();
