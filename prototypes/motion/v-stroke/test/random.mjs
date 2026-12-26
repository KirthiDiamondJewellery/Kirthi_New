// Ten changes in a row at random, 40 to 600 ms apart: a part, the necklace of a page, the logo, the browser's back and forward, the menu (opened and closed, or a page chosen), the link at the foot,
// a piece, its photograph in the viewer, the enquiry sheet, a swipe, the phone turned. Then everything has to lie as after a fresh load of the same address: the same picture, the same words, nothing left over, nothing moving, no error.
// usage: URL=... node test/random.mjs [--n 5 rounds] [--seed 1] [--w 390 --h 844] [--wide: a mouse at 1440 x 900] [--reduced] [--cpu 1] [--start '#/boutique': begins there] [--with piece,back,forward: these come up more often] [--keep: writes the two pictures of a round that failed to film/]
import fs from 'node:fs';
import { chromium, phone, report, opt, comparer } from './lib.mjs';
const PARTS = ['boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal'], wide = !!opt('wide', false), size = wide ? { wide, w: 1440, h: 900 } : { w: +opt('w', 390), h: +opt('h', 844) };
const r = report(); let done = 0; const end = () => { console.log(`${done} rounds of ten`); r.end(); process.exit(done ? process.exitCode : 2); }; setTimeout(end, 57000).unref();      // a round that is not finished by then does not count
const b = await chromium.launch(), o = { ...size, reduced: !!opt('reduced', false), cpu: +opt('cpu', 1) };
let seed = +opt('seed', 1); const chance = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, one = (list) => list[Math.floor(chance() * list.length)];

const look = (p) => p.evaluate(() => {
  const q = (s) => document.querySelector(s), page = q('[data-page]:not([hidden]):not([data-leaf])'), box = (e) => { if (!e) return null; const c = e.getBoundingClientRect(); return [c.left, c.top, c.width, c.height].map((v) => Math.round(v * 10) / 10).join(' '); };
  return { page: page.dataset.page, address: location.hash || '#/home', state: page.querySelector('.frame') ? q('.picture').dataset.state : 'none', step: history.state?.step ?? 0, y: Math.round(scrollY), high: document.documentElement.scrollHeight,
    necklace: page.querySelector('.frame') ? box(q('.ground > .picture')) : 'none', edge: page.querySelector('.frame') ? Math.round(q('.ground').getBoundingClientRect().bottom) : 'none', heading: box(page.querySelector('h1')), words: page.innerText.length + ' ' + page.innerText.slice(0, 80).replace(/\s+/g, ' '),
    left: [...document.querySelectorAll('[data-leaf], .flight, .plate, .menu-word, [data-away], [data-leaving]')].length,
    // what cannot be seen on this page, but would be missing on the next: words that were left faint, photographs with another crop, parts that cannot be reached
    faint: [...document.querySelectorAll('h1, .sub, .pn-cap, #menu .name, #menu .menu-first, #menu .menu-names li')].filter((e) => getComputedStyle(e).opacity !== '1').map((e) => e.textContent.trim().slice(0, 20)).join('|'), crops: [...document.images].map((i) => getComputedStyle(i).objectPosition).join('|'), inert: [...document.body.children].filter((e) => e.inert).length,
    shown: [...document.querySelectorAll('[data-page]')].filter((n) => getComputedStyle(n).display !== 'none').length, open: document.querySelectorAll('dialog[open]').length, moving: document.getAnimations().filter((a) => a.playState === 'running').length, busy: !!window.__stones?.busy, canvases: document.querySelectorAll('.ground canvas').length };
});
const differ = await comparer(b);
// Every photograph in the window has come. What lies beside the window, in a row that is drawn sideways, the browser only fetches when somebody goes there. Gives back what has not come after four seconds
const loaded = (p) => p.evaluate(() => Promise.all([...document.images].filter((i) => { const c = i.getBoundingClientRect(); return c.width && c.bottom > 0 && c.top < innerHeight && c.right > 0 && c.left < innerWidth && !i.closest('[hidden]'); }).map((i) => Promise.race([i.decode().then(() => null, () => null), new Promise((f) => setTimeout(() => f(i.getAttribute('src')), 4000))]))).then((l) => l.filter(Boolean)));

const t0 = Date.now(); console.log(`seed ${seed}`);      // the same seed gives the same changes, as far as the page is in time
for (let round = 1; round <= +opt('n', 5) && Date.now() - t0 < 38000; round++) {
  const t = await phone(b, { ...o, start: opt('start', '') }), did = [], inside = ([x, y], w = o.w, h = o.h) => x > 0 && x < w && y > 60 && y < h - (wide ? 10 : 80);
  const touch = async (at) => { if (wide) { await t.page.mouse.move(at[0] - 3, at[1]); await t.page.mouse.move(at[0], at[1]); await t.page.mouse.click(at[0], at[1]); } else await t.finger.tap(at[0], at[1], 30 + chance() * 60); };
  const there = (sel) => t.page.evaluate((s) => !!document.querySelector(s)?.getClientRects().length, sel);
  const acts = {
    part: async () => { const p = one(PARTS); if ((await t.view()) !== 'home') return false; const at = await t.at(p); if (!inside(at)) return false; await touch(at); return p; },
    necklace: async () => { const s = '[data-page]:not([hidden]) .homeward'; if (!(await there(s))) return false; const at = await t.mid(s); if (!inside(at)) return false; await touch(at); return ''; },
    logo: async () => { await touch(await t.mid('.wordmark')); return ''; },
    back: async () => { if (!(await t.page.evaluate(() => (history.state?.step ?? 0) > 0))) return false; await t.page.evaluate(() => history.back()); return ''; },
    forward: async () => { await t.page.evaluate(() => history.forward()); return ''; },
    menu: async () => { await touch(await t.mid('[data-open="menu"]')); await t.wait(60 + chance() * 400); const p = one([...PARTS, 'home', 'closed']); await touch(await t.mid(p === 'closed' ? '[data-open="menu"]' : `#menu [data-nav="${p}"]`)); return p; },
    foot: async () => { const s = 'main > .end > .back-home'; await t.page.evaluate(() => scrollTo(0, 1e6)); await t.wait(80); if (!(await there(s))) return false; await touch(await t.mid(s)); return ''; },
    piece: async () => { const s = '[data-page="boutique"] .tile .slot'; if (!(await there(s))) return false; await t.page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), s); await t.wait(60); await touch(await t.mid(s)); return ''; },
    enquire: async () => { const s = '.dock .primary[data-open="enquire"]'; if (await there('dialog[open]')) return false; await touch(await t.mid(s)); await t.page.waitForTimeout(60 + chance() * 500); const way = one(['Escape', 'close', 'veil']);
      if (way === 'Escape') await t.page.keyboard.press('Escape'); else if (way === 'close') await touch(await t.mid('#enquire [data-close]')); else await touch(wide ? [200, 500] : [o.w / 2, 30]); return way; },
    viewer: async () => { const s = '[data-page="piece"]:not([hidden]) .gallery .slot'; if (!(await there(s)) || (await there('dialog[open]'))) return false; const at = await t.mid(s); if (!inside(at)) return false; await touch(at); await t.page.waitForTimeout(60 + chance() * 500); const way = one(['Escape', 'close', (await t.page.evaluate(() => (history.state?.step ?? 0) > 0)) ? 'back' : 'close']);
      if (way === 'Escape') await t.page.keyboard.press('Escape'); else if (way === 'close') await touch(await t.mid('#viewer [data-close]')); else await t.page.evaluate(() => history.back()); return way; },
    swipe: async () => { if (wide) await t.page.mouse.wheel(0, chance() * 900 - 300); else { const y = o.h * 0.62, d = chance() * 360 - 160; await t.finger.down(o.w - 12, y); await t.finger.slide([o.w - 12, y], [o.w - 12, y - d], 6); await t.finger.up(); } return ''; },
    turned: async () => { await t.page.setViewportSize({ width: o.h, height: o.w }); await t.wait(50 + chance() * 300); await t.page.setViewportSize({ width: o.w, height: o.h }); return ''; },
  };
  const names = ['part', 'part', 'part', 'part', 'necklace', 'logo', 'back', 'back', 'forward', 'menu', 'foot', 'piece', 'viewer', 'enquire', 'swipe', ...(wide ? [] : ['turned']), ...(opt('with', '') ? opt('with').split(',') : [])];
  while (did.length < 10) { const name = one(names), more = await acts[name](); if (opt('say', false)) console.error(Date.now() - t0, name, more); if (more === false) continue; const pause = Math.round(40 + chance() * 560); did.push(`${name}${more ? ' ' + more : ''} ${pause}`); await t.page.waitForTimeout(pause); }
  for (let i = 0; i < 2 && (await there('dialog[open]')); i++) { await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(60); }      // twice: the first only closes the list box of the enquiry sheet, if a finger has opened that
  await t.page.evaluate(() => document.activeElement?.blur());      // after Escape the button has the ring of the keyboard, and should
  if (wide) await t.page.mouse.move(4, o.h - 4);
  for (let i = 0; i < 40; i++) { const s = await look(t.page); if (i > 7 && !s.moving && !s.busy && !s.left) break; await t.wait(100); }      // the longest movement, the swing on The Maison, takes 1,600 ms
  await t.wait(200); const blank = await loaded(t.page), is = await look(t.page), shot = await t.page.screenshot();
  const f = await phone(b, { ...o, cpu: 1, start: is.address }); await f.page.evaluate((y) => scrollTo(0, y), is.y); await f.wait(500); await loaded(f.page); if (wide) await f.page.mouse.move(4, o.h - 4); await f.wait(150);
  const should = await look(f.page), like = await f.page.screenshot(), d = await differ(shot, like), off = Object.keys(should).filter((k) => k !== 'step' && String(is[k]) !== String(should[k])).map((k) => `${k}: ${is[k]} for ${should[k]}`);
  if (blank.length) off.push('photographs that never came: ' + blank.join(' ')); const fine = !off.length && d.group < 5 && d.share < 0.001 && !t.errors.length; done++;
  r.ok(`round ${round}, ends on ${is.page} at ${is.y}`, fine, `${fine ? `the same, at most ${d.most} of 255 apart, ${d.group} together` : `${(d.share * 100).toFixed(3)} percent differ, ${d.group} squares lie together, at ${JSON.stringify(d.at)}; ${off.join('; ')}; ${t.errors.join(' ')}`}   ${did.join(', ')}`);
  if (!fine && opt('keep', false)) { fs.writeFileSync(`film/random-${round}-is.png`, shot); fs.writeFileSync(`film/random-${round}-should.png`, like); }
  await t.ctx.close(); await f.ctx.close();
}
await b.close(); end();
