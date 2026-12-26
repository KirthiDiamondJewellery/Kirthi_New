// Home by the small picture at the foot, and a part chosen while the dark square is still growing out of it: the page it grows over has to stay beneath it until it is covered (no blank paper beside
// the square), and afterwards everything lies as after a direct link. The foot is touched by the finger; the part's own link is clicked inside the page, where the part is seen just then, when the square has been growing for so many ms:
// on a crowded machine a finger sent from outside comes too late. usage: URL=... node test/beneath.mjs [--wide] [--seed 1]
import { chromium, phone, report, opt, comparer } from './lib.mjs';
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const names = ['boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal'], wide = !!opt('wide', false), size = wide ? { wide, w: 1440, h: 900 } : { w: 390, h: 844 }, b = await chromium.launch(), r = report(), differ = await comparer(b);
let seed = +opt('seed', 1); const chance = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
const look = (t) => t.page.evaluate(() => ({ page: document.documentElement.dataset.view, state: document.querySelector('.picture').dataset.state, leaf: document.querySelectorAll('[data-leaf]').length, inert: document.querySelectorAll('[data-page][inert]').length,
  plate: document.querySelectorAll('.ground > .plate').length, foot: document.querySelectorAll('.end').length, layer: getComputedStyle(document.querySelector('[data-page]:not([hidden]) .paper')).zIndex, moving: document.getAnimations().length }));
const still = {}, direct = async (part) => { if (!still[part]) { const t = await phone(b, { ...size, start: '#/' + part }); await t.wait(500); still[part] = [await t.page.screenshot(), JSON.stringify(await look(t))]; await t.ctx.close(); } return still[part]; };
let caught = 0, all = 0, tries = 0;
for (; tries < 7 || (caught < 2 && tries < 28); tries++) {      // when the machine is crowded, the square may be grown before it is looked at: more of them, until two were caught
  const from = names[tries % 7];
  const t = await phone(b, { ...size, start: '#/' + from }), to = names.filter((n) => n !== from)[Math.floor(chance() * 6)], gap = Math.round(30 + chance() * 200);
  await t.page.evaluate(() => scrollTo(0, 1e6)); await t.wait(200);
  await t.page.evaluate(([to, gap]) => {
    const seen = (window.__beside = []); let sent = false, was = [0, 0]; addEventListener('pointerup', (e) => (was = [e.clientX, e.clientY]), true);
    const note = () => { const q = document.querySelector('.ground > .plate')?.getBoundingClientRect(); if (q) seen.push({ open: q.right < innerWidth - 1 || q.top > 90, page: !!document.querySelector('[data-leaf="beneath"]') }); };
    (function watch() {      // at once after the change, and in every frame: does the light page show beside the square, and is there a page? After the change the square is grown in 50 to 125 ms, and a crowded machine may show no frame in that time
      const plate = document.querySelector('.ground > .plate'), q = plate?.getBoundingClientRect();
      if (q && !sent && plate.getAnimations()[0]?.currentTime >= gap) {
        const dot = document.querySelector(`[data-page="home"] .pn-dot[data-s="${to}"]`), p = document.querySelector('.ground > .picture').getBoundingClientRect(); sent = window.__sent = true;
        const w = window.__stones.where(to), x = p.left + (w.x * p.width) / 900, y = p.top + (w.y * p.height) / 1206, near = Math.hypot(x - was[0], y - was[1]) < 30;      // at the place of the first touch it would count as the second half of a double tap (sheets.js) and do nothing
        dot.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x + (near ? 60 : 0), clientY: y })); note();
      } else if (sent) note();
      requestAnimationFrame(watch);
    })();
  }, [to, gap]);
  const foot = await t.mid('main > .end > .back-home'); if (wide) await t.page.mouse.click(...foot); else await t.finger.tap(...foot, 40);
  await t.wait(1500); if (to === 'maison') await t.wait(800); if (wide) { await t.page.mouse.move(5, 895); await t.wait(500); }
  if (!(await t.page.evaluate(() => window.__sent))) { console.log(`     ${from}: some of its dark is still on the screen at its end, so home does not grow out of the small picture here`); await t.ctx.close(); continue; }
  const beside = await t.page.evaluate(() => window.__beside), open = beside.filter((f) => f.open).length, blank = beside.filter((f) => f.open && !f.page).length, s = await look(t), [shot, want] = await direct(to), d = await differ(await t.page.screenshot(), shot);
  caught += !!open; all += open; const fine = !blank && d.group < 12 && JSON.stringify(s) === want && !t.errors.length;
  r.ok(`${from}, home, ${to} chosen when the square had grown for ${gap} ms: ${open} times the page beside it could be seen, blank ${blank} times. Afterwards as after a direct link`, fine, fine ? '' : { group: d.group, at: d.at, s, want, errors: t.errors });
  await t.ctx.close();
}
r.ok(`${caught} of ${tries} were caught while the square was growing, looked at ${all} times`, caught > 0);
await b.close(); r.end(); process.exit();
