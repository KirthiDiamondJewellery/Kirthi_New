// Every way to every page and back, and after each: is all of it where it belongs? The page and its address, the necklace and the edge in their places, the stones in the state of that page,
// the words there, nothing left over of the page before, nothing moving any more. usage: URL=... node test/ways.mjs [touch mouse keys links back deep menu list ...]
import { chromium, phone, report, URL } from './lib.mjs';
const seenMid = (t) => t.page.evaluate(() => { const r = document.querySelector('[data-page]:not([hidden]) .homeward').getBoundingClientRect(), top = document.querySelector('.bar.top').offsetHeight, low = Math.min(document.querySelector('.ground').getBoundingClientRect().bottom, innerHeight); return [(Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2, (Math.max(top, r.top) + Math.min(low, r.bottom)) / 2]; });
const PARTS = ['boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal'], named = process.argv.slice(2), on = (n) => !named.length || named.includes(n), r = report(), b = await chromium.launch();
const look = (t) => t.page.evaluate(() => {
  const q = (s) => document.querySelector(s), page = q('[data-page]:not([hidden]):not([data-leaf])'), frame = page.querySelector('.frame'), pic = q('.ground > .picture').getBoundingClientRect(), f = frame?.getBoundingClientRect(), ground = q('.ground'), bad = [];
  const shown = [...document.querySelectorAll('[data-page]')].filter((p) => getComputedStyle(p).display !== 'none').map((p) => p.dataset.page); if (shown.length > 1) bad.push('two pages: ' + shown);
  if (document.querySelector('[data-leaf], .flight, .plate')) bad.push('left over'); if (location.hash && location.hash !== '#/' + page.dataset.page) bad.push('address ' + location.hash);
  if (frame) { const off = Math.max(...['left', 'top', 'width'].map((k) => Math.abs(pic[k] - f[k]))); if (off > 0.6) bad.push('necklace off by ' + off.toFixed(1)); const e = ground.getBoundingClientRect().bottom - page.querySelector('.head').getBoundingClientRect().bottom; if (Math.abs(e) > 0.6) bad.push('edge off by ' + e.toFixed(1)); if (q('.picture').dataset.state !== frame.dataset.necklace) bad.push('state ' + q('.picture').dataset.state); if ((frame.dataset.necklace !== 'whole' || !!q('.pn-dot:focus-visible:not([data-quiet])')) !== q('.picture').hasAttribute('data-pieces')) bad.push('pieces ' + q('.picture').hasAttribute('data-pieces')); } else if (!ground.hidden) bad.push('the ground is still there');
  for (const w of page.querySelectorAll('.words > *, .pn-cap')) if (+getComputedStyle(w).opacity !== 1) bad.push('words at ' + getComputedStyle(w).opacity);
  const moving = document.getAnimations().filter((a) => a.playState === 'running').length; if (moving) bad.push(moving + ' still moving'); if (window.__stones?.busy) bad.push('stones busy');
  if (document.documentElement.scrollWidth > innerWidth) bad.push('wider than the screen'); if (document.querySelector('dialog[open]')) bad.push('a sheet is open');
  if (page.querySelector('.paper') && getComputedStyle(page.querySelector('.paper')).transform !== 'none') bad.push('the light page is moved');
  return { page: page.dataset.page, y: Math.round(scrollY), focus: document.activeElement?.dataset?.s || document.activeElement?.localName, bad };
});
const see = async (name, t, page, more = () => true) => { let s; for (let i = 0; i < 25; i++) { s = await look(t); if (s.page === page && !s.bad.length) break; await t.wait(100); } r.ok(name, s.page === page && !s.bad.length && more(s), `${s.page} y ${s.y} ${s.focus} ${s.bad.join(', ')}`); };
const back = (t) => t.page.evaluate(() => history.back()), done = async (t, what) => { if (t.errors.length) r.ok(what + ': no errors', false, t.errors); await t.ctx.close(); };
const wide = { wide: true, w: 1440, h: 900 };
if (on('touch')) { const t = await phone(b); for (const p of PARTS) { await t.finger.tap(...(await t.at(p))); await see('touch: ' + p, t, p); await back(t); await see('  and back', t, 'home'); } await done(t, 'touch'); }
if (on('mouse')) { const t = await phone(b, wide); for (const p of PARTS) { const [x, y] = await t.at(p); await t.page.mouse.move(x - 3, y); await t.wait(120); await t.page.mouse.click(x, y); await see('mouse: ' + p, t, p); await t.page.mouse.move(700, 880); await back(t); await see('  and back', t, 'home'); } await done(t, 'mouse'); }
if (on('keys')) { const t = await phone(b, wide); for (const p of PARTS) { await t.page.keyboard.press('Shift'); await t.page.focus(`.pn-dot[data-s="${p}"]`); await t.page.keyboard.press('Enter'); await t.wait(60); const at = await look(t); r.ok(`keys: ${p}, there in the next frame`, at.page === p && !at.bad.length, `${at.page} ${at.focus} ${at.bad.join(', ')}`); await back(t); await see('  and back, the focus where it was', t, 'home', (s) => s.focus === p); } await done(t, 'keys'); }
if (on('links')) for (const [k, o] of [['phone', {}], ['wide', wide]]) for (const p of [...PARTS, 'piece', 'article', 'home']) { const t = await phone(b, { ...o, start: '#/' + p }); await see(`by its address, ${k}: ${p}`, t, p); await done(t, p); }
// 600 ms after a page has opened a finger on the necklace means the way home, before that another part: touch.js
if (on('back')) for (const [way, go] of Object.entries({ logo: (t) => t.mid('.wordmark'), necklace: async (t) => seenMid(t) })) { const t = await phone(b); for (const p of PARTS) { await t.finger.tap(...(await t.at(p))); await see(p, t, p); await t.wait(600); await t.finger.tap(...(await go(t))); await see(`  home by the ${way}`, t, 'home'); } await done(t, way); }
if (on('foot')) { const t = await phone(b); for (const p of PARTS) { await t.finger.tap(...(await t.at(p))); await see(p, t, p); await t.page.evaluate(() => scrollTo(0, 1e6)); await t.wait(150); await t.finger.tap(...(await t.mid('main > .end > .back-home'))); await see('  home by the link at its foot', t, 'home', (s) => s.y === 0); } await done(t, 'foot'); }
if (on('deep')) { const t = await phone(b); for (const p of PARTS) { await t.finger.tap(...(await t.at(p))); await t.wait(700); await t.page.evaluate(() => scrollTo(0, 700)); await t.wait(150); if (p > 'h') await t.finger.tap(...(await t.mid('.wordmark'))); else await back(t); await see(`from deep inside ${p}, ${p > 'h' ? 'by the logo' : 'by the browser'}`, t, 'home', (s) => s.y === 0); } await done(t, 'deep'); }
if (on('menu')) { const t = await phone(b); for (const p of [...PARTS, 'home']) { await t.finger.tap(...(await t.mid('[data-open="menu"]'))); await t.wait(450); await t.finger.tap(...(await t.mid(`#menu [data-nav="${p}"]`))); await see('menu: ' + p, t, p, (s) => s.y === 0); } await done(t, 'menu'); }
if (on('calm')) for (const [k, o] of [['phone', {}], ['wide', wide]]) {      // less motion: nothing travels. One frame after the change everything stands where it belongs, and is only still a little dim
  const t = await phone(b, { ...o, reduced: true });
  for (const p of PARTS) {
    const [x, y] = await t.at(p); if (o.wide) { await t.page.mouse.move(x - 3, y); await t.wait(120); await t.page.mouse.click(x, y); } else await t.finger.tap(x, y);
    const off = await t.page.evaluate(async () => { const f = () => new Promise(requestAnimationFrame); await f(); await f(); const a = document.querySelector('.ground > .picture').getBoundingClientRect(), b = document.querySelector('[data-page]:not([hidden]) .frame').getBoundingClientRect(); return Math.abs(a.left - b.left) + Math.abs(a.top - b.top) + Math.abs(a.width - b.width); });
    r.ok(`calm, ${k}: ${p}, in its place at once`, off < 1, off.toFixed(1)); await see('  finished', t, p); if (o.wide) await t.page.mouse.move(700, 880); await back(t); await see('  and back', t, 'home');
  }
  await done(t, 'calm ' + k);
}
if (on('desk')) {      // with a mouse on a wide window: out by a click, home by the logo, the necklace and the link at the foot in turn; the menu; from a list to a piece
  const t = await phone(b, wide), click = async (sel) => { const [x, y] = await t.mid(sel); await t.page.mouse.move(x - 3, y); await t.wait(100); await t.page.mouse.click(x, y); };
  for (const [i, p] of [...PARTS, 'boutique', 'maison'].entries()) {
    const [x, y] = await t.at(p); await t.page.mouse.move(x - 3, y); await t.wait(120); await t.page.mouse.click(x, y); await see('desk: ' + p, t, p); await t.wait(600);
    const [name, sel] = [['logo', '.wordmark'], ['necklace', '[data-page]:not([hidden]) .homeward'], ['link at its foot', 'main > .end > .back-home']][i % 3];
    if (i % 3 === 2) { await t.page.evaluate(() => scrollTo(0, 1e6)); await t.wait(200); } await click(sel); await see(`  home by the ${name}`, t, 'home', (s) => s.y === 0);
  }
  await click('[data-open="menu"]'); await t.wait(500); await click('#menu [data-nav="boutique"]'); await see('desk: the menu to The Boutique', t, 'boutique');
  const first = '[data-page="boutique"] .tile .slot'; await t.page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), first); await t.wait(400); const y = await t.page.evaluate(() => Math.round(scrollY));
  await click(first); await see('desk: to a piece', t, 'piece'); await back(t); await see('  and back', t, 'boutique', (s) => Math.abs(s.y - y) < 2); await done(t, 'desk');
}
if (on('list')) {
  const t = await phone(b, { start: '#/boutique' }), first = '[data-page="boutique"] .tile .slot'; await t.page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), first); await t.wait(500); const y = await t.page.evaluate(() => Math.round(scrollY));
  await t.finger.tap(...(await t.mid(first))); await see('list: to a piece', t, 'piece', (s) => s.y === 0); await back(t); await see('  back by the browser, as far down as before', t, 'boutique', (s) => Math.abs(s.y - y) < 2);
  await t.finger.tap(...(await t.mid(first))); await see('list: to the piece again', t, 'piece'); const link = await t.mid('[data-page="piece"] .back'); await t.finger.tap(...link); await see('  back by the link to the list', t, 'boutique', (s) => Math.abs(s.y - y) < 2);
  await t.page.evaluate(() => { location.hash = '#/journal'; }); await see('list: The Journal', t, 'journal'); await t.page.evaluate(() => { const a = document.querySelector('[data-page="journal"] a[href="#/article"]'); a.scrollIntoView({ block: 'center' }); }); await t.wait(400); const j = await t.page.evaluate(() => Math.round(scrollY));
  await t.finger.tap(...(await t.mid('[data-page="journal"] a[href="#/article"]'))); await see('  to an article', t, 'article', (s) => s.y === 0); await back(t); await see('  and back', t, 'journal', (s) => Math.abs(s.y - j) < 2); await done(t, 'list');
}
await b.close(); r.end(); process.exit();
