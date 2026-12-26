// No WebGL, or the second file does not come: is the page there, finished, the plain necklace in its place? usage: URL=... node test/plain.mjs [<out.png>]
import { chromium, phone, report } from './lib.mjs';
const r = report(), b = await chromium.launch(), out = process.argv[2];
const none = () => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : get.call(this, k, ...a); }; };
const stands = (t) => t.page.evaluate(() => { const p = document.querySelector('.ground > .picture'), a = p.getBoundingClientRect(), f = document.querySelector('[data-page]:not([hidden]) .frame').getBoundingClientRect(), g = document.querySelector('.ground').getBoundingClientRect().bottom, h = document.querySelector('[data-page]:not([hidden]) .head').getBoundingClientRect().bottom, see = getComputedStyle(p.querySelector('.plain')).visibility, line = getComputedStyle(p.querySelector('.lines')).visibility;
  return { page: document.documentElement.dataset.view, plain: 'plain' in document.documentElement.dataset, off: Math.max(...['left', 'top', 'width', 'height'].map((k) => Math.abs(a[k] - f[k]))), edge: Math.abs(g - h), see, line, words: Math.min(...[...document.querySelectorAll('[data-page]:not([hidden]) .words > *')].map((e) => +getComputedStyle(e).opacity)), left: document.querySelectorAll('[data-leaf]').length }; });
const fine = (s, page) => s.page === page && s.plain && s.off < 1 && s.edge < 1 && s.see === 'visible' && s.line === 'hidden' && s.words === 1 && !s.left;
for (const [name, o] of [['no WebGL', { init: none }], ['the second file does not come', { route: (p) => p.route('**/*.later.js', (x) => x.abort()) }], ['no piece data', { route: (p) => p.route('**/pieces.json', (x) => x.abort()) }]]) {
  let t = await phone(b, { ...o, seen: false }); await t.wait(500); let s = await stands(t); r.ok(`${name}: home, first visit`, fine(s, 'home'), s);
  for (const part of ['boutique', 'maison', 'custom']) { await t.finger.tap(...(await t.at(part))); await t.wait(700); s = await stands(t); r.ok(`${name}: ${part}`, fine(s, part), s); if (out && part === 'boutique' && name === 'no WebGL') await t.page.screenshot({ path: out }); await t.page.evaluate(() => history.back()); await t.wait(700); s = await stands(t); if (!fine(s, 'home')) r.ok(`${name}: home again`, false, s); }
  const bad = t.errors.filter((e) => !/ERR_FAILED|Failed to load/.test(e)); r.ok(`${name}: no errors`, !bad.length, bad); await t.ctx.close();
  t = await phone(b, { ...o, start: '#/heritage' }); await t.wait(300); s = await stands(t); r.ok(`${name}: by a direct link`, fine(s, 'heritage'), s); await t.ctx.close();
}
await b.close(); r.end(); process.exit();
