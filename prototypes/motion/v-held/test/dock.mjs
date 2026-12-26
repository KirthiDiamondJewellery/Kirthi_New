// The consultation button: is it where it is seen, in the order of the Tab key, usable with the menu down, and after the window has changed its width, menu open or closed? usage: URL=... node test/dock.mjs
import { chromium, phone, report } from './lib.mjs';
const b = await chromium.launch(), r = report(), t = await phone(b, { wide: true, w: 1440, h: 900 });
const look = () => t.page.evaluate(() => { const d = document.querySelector('.dock'), q = d.querySelector('.primary').getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2; return { parent: d.parentElement.className || d.parentElement.localName, next: d.nextElementSibling?.className || d.nextElementSibling?.localName, inert: d.inert, box: [q.left, q.top, q.width, q.height].map(Math.round).join(' '), hit: !!document.elementFromPoint(x, y)?.closest('.dock') }; });
const size = async (w, h) => { await t.page.setViewportSize({ width: w, height: h }); await t.page.waitForTimeout(400); };
let s = await look(); r.ok('1440: in the header, before Menu', s.parent === 'bar top' && s.next === 'menu-btn' && s.hit && !s.inert, s);
await size(700, 900); s = await look(); r.ok('made narrow: at the foot of the screen, after the ground', s.parent === 'body' && s.hit && !s.inert, s);
await t.page.click('.menu-btn'); await t.wait(600); s = await look(); r.ok('narrow, menu down: behind it, cannot be reached', s.inert && !s.hit, s);
await size(1440, 900); s = await look(); r.ok('made wide while the menu is down: in the header, can be used', s.parent === 'bar top' && s.hit && !s.inert, s);
await size(700, 900); s = await look(); r.ok('and narrow again, the menu still down: behind it', s.inert && !s.hit, s);
await size(1440, 900); await t.page.click('.dock .primary'); await t.wait(900); let d = await t.page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((e) => e.id).join()); r.ok('wide, menu down, the button pressed: the enquiry sheet, alone', d === 'enquire', d);
await t.page.keyboard.type('Anna'); d = await t.page.evaluate(() => document.querySelector('#enquire [name="name"]').value); await t.page.click('#enquire [name="name"]'); await t.page.keyboard.type('Anna'); const v = await t.page.evaluate(() => document.querySelector('#enquire [name="name"]').value); r.ok('a name can be written there', v.endsWith('Anna'), v);
await t.page.click('#enquire .sheet-head [data-close]'); await t.wait(700); s = await t.page.evaluate(() => [...document.querySelectorAll('[inert]')].map((e) => e.className || e.localName)); r.ok('closed: nothing stays out of reach', !s.length, s);
r.ok('no errors', !t.errors.length, t.errors); await b.close(); r.end(); process.exit();
