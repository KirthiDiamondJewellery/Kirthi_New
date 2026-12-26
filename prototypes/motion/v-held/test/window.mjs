// The window changes while a page stands: a phone is turned, an address bar goes away, a window is pulled larger. In the frame after it the necklace has to lie in its frame, drawn as finely as after a fresh load.
//   URL=... node test/window.mjs       Upright and sideways, usual and with less motion
import { chromium, phone, report } from './lib.mjs';
const { ok, end } = report(), b = await chromium.launch(); setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const look = () => { const q = (e) => e.getBoundingClientRect(), a = q(document.querySelector('.ground > .picture')), f = q(document.querySelector('[data-page]:not([hidden]) .frame')), c = document.querySelector('.ground .pieces'); return { points: [c.width, c.height], off: Math.max(Math.abs(a.left - f.left), Math.abs(a.top - f.top), Math.abs(a.width - f.width)), wide: Math.round(f.width) }; };
for (const reduced of [false, true]) for (const start of ['', '#/boutique']) {
  const sizes = [[390, 844], [844, 390], [390, 844], [390, 780], [360, 640], [768, 1024], [390, 844]], fresh = {}, name = `${start || 'home'}${reduced ? ', less motion' : ''}`;
  for (const [w, h] of sizes) if (!fresh[w + 'x' + h]) { const t = await phone(b, { w, h, reduced, start }); fresh[w + 'x' + h] = await t.page.evaluate(look); await t.ctx.close(); }
  const t = await phone(b, { reduced, start }), size = (w, h) => t.cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true }), bad = [];
  for (const [w, h] of sizes) {
    // as it is in the very next frame that is shown, and a while later
    await t.page.evaluate((src) => { window.__next = null; const f = eval(src); addEventListener('resize', () => requestAnimationFrame(() => setTimeout(() => (window.__next = f()))), { once: true }); }, `(${look})`);
    await size(w, h); await t.wait(200); const next = await t.page.evaluate(() => window.__next), later = await t.page.evaluate(look), want = fresh[w + 'x' + h];
    for (const [when, s] of [['next frame', next], ['later', later]]) if (s && (s.off > 0.6 || Math.abs(s.points[0] / want.points[0] - 1) > 0.02 || Math.abs(s.points[1] / want.points[1] - 1) > 0.02)) bad.push(`${w}x${h} ${when}: ${s.points.join('x')} points for ${want.points.join('x')}, ${s.off.toFixed(1)} px off`);
  }
  ok(name, !bad.length && !t.errors.length, [...bad, ...t.errors].slice(0, 6)); await t.ctx.close();
}
await b.close(); process.exit(end() ? 1 : 0);
