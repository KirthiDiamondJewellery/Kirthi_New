// Many people tap or click everything twice. The second time the finger is at the same place on the glass, but by then something else lies there: it must not choose anything on it.
//   URL=... node test/twice.mjs [--wide] [--gaps 100,200,300,400]      gaps: ms between the first one's end and the second one's beginning
// On a crowded machine the second one comes later than it was sent. The page counts by the fingers' own times, and after 500 ms a tap is a new one: such a case says nothing and is made again (the time it really was is read from the page)
import { chromium, phone, report, opt } from './lib.mjs';
const wide = !!opt('wide', false), gaps = String(opt('gaps', '100,200,300,400')).split(',').map(Number), { ok, end } = report(), b = await chromium.launch(), HALF = 500;
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const t = await phone(b, { ...(wide ? { wide, w: 1440, h: 900 } : {}), init: () => { const l = (window.__fingers = []); for (const k of ['pointerdown', 'pointerup']) addEventListener(k, (e) => { l.push([k, e.timeStamp]); if (l.length > 4) l.shift(); }, true); } }), PARTS = ['boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal'];
const now = () => t.page.evaluate(() => ({ page: document.documentElement.dataset.view, steps: history.state.step, sheet: document.querySelector('dialog[open], dialog[data-leaving]')?.id ?? '' }));
const press = async (x, y, n) => { for (const type of ['mousePressed', 'mouseReleased']) { await t.cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: n }); if (n && type === 'mousePressed') await t.wait(50); } };
const once = async ([x, y]) => { if (wide) { await t.page.mouse.move(x, y); await press(x, y, 1); } else await t.finger.tap(x, y, 50); };
const twice = async ([x, y], gap) => { if (wide) { await t.page.mouse.move(x, y); await t.wait(120); await press(x, y, 1); await t.wait(gap); await press(x, y, 2); } else { await t.finger.tap(x, y, 50); await t.wait(gap); await t.finger.tap(x + 3, y - 2, 50); } };
// ms that really were between the last two
const between = () => t.page.evaluate(() => { const l = window.__fingers.slice(-4); return l.length === 4 && l.map((x) => x[0]).join() === 'pointerdown,pointerup,pointerdown,pointerup' ? l[2][1] - l[1][1] : 0; });
// Made up to five times, until the second one really came within half a second, or all is well anyway
const again = async (what) => { for (let i = 0; ; i++) { const [name, fine, says, ms] = await what(); if (fine || ms < HALF || i > 3) { ok(name, fine, says + (fine ? '' : `, ${Math.round(ms)} ms between them`)); return; } } };
// after both: the page that was meant, one step further in the history (or none), nothing open
const see = async (name, want, before, more = 1) => { const ms = await between(); await t.wait(800); const n = await now(); if (n.sheet) { await t.page.keyboard.press('Escape'); await t.wait(500); } return [name, n.page === want && n.steps === before.steps + more && !n.sheet, `${n.page}, ${n.steps - before.steps} steps${n.sheet ? ', open: ' + n.sheet : ''}`, ms]; };
const go = async (p) => { await t.page.evaluate((n) => { location.hash = "#/" + n; }, p); await t.wait(620); return now(); };
// the button for an enquiry that can be seen; the sheet has to be there afterwards
const enquire = async () => { await once(await t.page.evaluate(() => { const r = [...document.querySelectorAll('.dock [data-open="enquire"]')].find((e) => e.offsetParent || e.getClientRects().length).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })); await t.wait(700); if ((await now()).sheet !== 'enquire') ok('the enquiry sheet opens', false); };
const show = async (s) => { await t.page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), s); await t.wait(250); return t.mid(s); };

for (const gap of gaps) {
  for (const part of PARTS) await again(async () => { const n = await go('home'); await twice(await t.at(part), gap); return see(`${part}, again after ${gap} ms`, part, n); });
  for (const from of ['boutique', 'maison']) await again(async () => { const n = await go(from); await twice(await t.mid(`[data-page="${from}"] .homeward`), gap); return see(`the necklace on ${from}, again after ${gap} ms`, 'home', n); });
  await again(async () => { const n = await go('journal'); await twice(await show('main > .end .back-home'), gap); return see(`the link at the foot, again after ${gap} ms`, 'home', n); });
  await again(async () => { const n = await go('boutique'); await twice(await show('[data-page="boutique"] .tile .slot'), gap); return see(`a piece in the list, again after ${gap} ms`, 'piece', n); });
  for (const [i, part] of PARTS.entries()) if (i % 2 === 0) await again(async () => { const n = await go('home'); await once(await t.mid('[data-open="menu"]')); await t.wait(450); await twice(await t.mid(`#menu [data-nav="${part}"]`), gap); return see(`${part} in the menu, again after ${gap} ms`, part, n); });
  { await go('home'); const m = await t.mid('[data-open="menu"]'), open = () => t.page.evaluate(() => [document.querySelector('#menu').open, document.querySelector('.menu-btn').textContent.trim()].join()); await twice(m, gap); await t.wait(700); const a = await open(); if (gap < 250) ok(`Menu, again after ${gap} ms: it is open`, a === 'true,Close', a); if (!a.startsWith('true')) { await once(m); await t.wait(700); }
    await twice(m, gap); await t.wait(700); const z = await open(); if (gap < 250) ok(`  and Close, again after ${gap} ms: it is closed`, z === 'false,Menu', z); if (z.startsWith('true')) { await once(m); await t.wait(500); } }
  await again(async () => { const n = await go('home'); await enquire(); await twice(await t.mid('#enquire .sheet-head [data-close]'), gap); return see(`Close on the enquiry sheet, again after ${gap} ms`, 'home', n, 0); });
  { await go('home'); await enquire(); await t.page.fill('#enquire [name="name"]', 'Test Visitor'); await t.page.fill('#enquire [name="phone"]', '+91 90000 00000'); await twice(await show('#enquire button[type="submit"]'), gap); await t.wait(900);
    const s = await t.page.evaluate(() => { const d = document.querySelector('#enquire'); return [d.open, 'sent' in d.dataset, getComputedStyle(d.querySelector('.thanks')).opacity]; }); ok(`Send, again after ${gap} ms`, s.join() === 'true,true,1', s.join()); await t.page.keyboard.press('Escape'); await t.wait(400); }
  await again(async () => { const n = await go('piece'); await once(await show('[data-page="piece"] .gallery .slot')); await t.wait(600); await twice(await t.mid('#viewer [data-close]'), gap); return see(`Close on a photograph, again after ${gap} ms`, 'piece', n, 0); });
}
ok('no errors', !t.errors.length, t.errors.slice(0, 2)); await b.close(); process.exit(end() ? 1 : 0);
