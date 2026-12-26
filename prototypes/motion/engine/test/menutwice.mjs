// A page is chosen in the menu, the menu is asked for again while the name is still on its way to its heading, and another page is chosen, at many distances. When all is over nothing may be left:
// every heading and every entry can be seen, no copy of a word lies about, the menu is closed, the page is the last one chosen. usage: URL=... node test/menutwice.mjs [--wide]
import { chromium, phone, report, opt } from './lib.mjs';
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const b = await chromium.launch(), r = report(), wide = !!opt('wide', false), t = await phone(b, { ...(wide && { wide, w: 1440, h: 900 }) }), touch = async (sel) => { const p = await t.mid(sel); for (let i = 0; i < 30 && !(await t.page.evaluate(([x, y, s]) => !!document.elementFromPoint(x, y)?.closest(s), [...p, sel])); i++) await t.wait(16);      // the sheet has to have uncovered it
  return wide ? t.page.mouse.click(...p) : t.finger.tap(...p, 30); };
const first = ['custom', 'maison', 'journal', 'brides'], then = ['heritage', 'boutique', 'methodology', 'home']; let i = 0;
for (const again of [60, 130, 220, 320]) for (const next of [40, 130, 240, 420]) {
  const a = first[i % 4], c = then[(i + (i >> 2)) % 4]; i++;
  await t.page.evaluate(() => { location.hash = '#/article'; }); await t.wait(600);      // longer than the third of a second in which two clicks on Menu count as one
  await touch('[data-open="menu"]'); await t.wait(420); await touch(`#menu [data-nav="${a}"]`); await t.wait(again); await touch('[data-open="menu"]'); await t.wait(next); await touch(`#menu [data-nav="${c}"]`); await t.wait(900);
  const s = await t.page.evaluate(() => ({ view: document.documentElement.dataset.view, faint: [...document.querySelectorAll('h1, #menu .name, #menu .menu-first, #menu .menu-names li')].filter((e) => getComputedStyle(e).opacity !== '1').map((e) => e.textContent.trim().replace(/\s+/g, ' ').slice(0, 24)), words: document.querySelectorAll('.menu-word').length, open: document.querySelectorAll('dialog[open], [data-leaving]').length, inert: [...document.body.children].filter((e) => e.inert).length }));
  r.ok(`${a}, the menu again after ${again}, ${c} after ${next}`, s.view === c && !s.faint.length && !s.words && !s.open && !s.inert, s);
}
if (t.errors.length) r.ok('no errors', false, t.errors); await b.close(); r.end(); process.exit();
