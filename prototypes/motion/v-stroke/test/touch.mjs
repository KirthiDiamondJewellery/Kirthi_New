// Real touches on the necklace. usage: node test/touch.mjs [--cpu 1] [--only name]
import { chromium, phone, report, opt } from './lib.mjs';
const only = opt('only', ''), cpu = +opt('cpu', 1), r = report();
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const b = await chromium.launch();
const cap = (t) => t.page.evaluate(() => document.querySelector('[data-pn-title]').textContent);
// Waits until the words say this, at most 900 ms: whether a name comes is asked here, how soon it comes by names.mjs. On a machine that is busy with other work it comes later
const comes = async (t, name) => { const t0 = Date.now(); while (Date.now() - t0 < 900) { if ((await cap(t)) === name) return [name, Date.now() - t0]; await t.wait(20); } return [await cap(t), 'never']; };
const run = async (name, fn, o = {}) => { if (only && !name.includes(only)) return; const t = await phone(b, { cpu, ...o }); try { await fn(t); } catch (e) { r.ok(name, false, String(e).slice(0, 300)); } if (t.errors.length) r.ok(name + ': no errors', false, t.errors); await t.ctx.close(); };

await run('tap', async (t) => {
  for (const [part, title] of [['boutique', 'The Boutique'], ['heritage', 'The Heritage'], ['maison', 'The Maison'], ['custom', 'Custom Jewellery']]) {
    const [x, y] = await t.at(part); await t.finger.tap(x, y); await t.wait(700);
    const s = await t.page.evaluate(() => [document.documentElement.dataset.view, document.querySelector('[data-page]:not([hidden]) h1').textContent, document.querySelectorAll('[data-leaf]').length, scrollY, document.activeElement?.localName]);
    r.ok(`tap opens ${part}`, s[0] === part && s[1] === title && s[2] === 0 && s[3] === 0, s); if (part === 'maison') await t.page.evaluate(() => document.activeElement.blur());      // as in a browser that lost the focus: it then takes the next one for the keyboard's
    await t.page.goBack(); await t.wait(600);
    const b = await t.page.evaluate(() => { const a = document.activeElement; return [document.documentElement.dataset.view, document.querySelectorAll('[data-leaf]').length, a.dataset.s, getComputedStyle(a).outlineStyle, document.querySelector('[data-pn-title]').textContent]; });
    r.ok(`back from ${part}: home's own words, the focus on its part, no ring`, b.join() === `home,0,${part},none,Choose a part of the necklace.`, b);
  }
});
await run('tap between the parts', async (t) => {
  const p = await t.page.evaluate(() => { const q = document.querySelector('.ground > .picture').getBoundingClientRect(); return [q.left, q.top, q.width / 900]; });
  const at = ([x, y]) => [p[0] + x * p[2], p[1] + y * p[2]];
  for (const [spot, want] of [[[300, 835], 'boutique'], [[640, 690], 'journal'], [[60, 400], 'heritage'], [[250, 200], 'maison'], [[800, 480], 'methodology'], [[700, 1100], 'custom'], [[450, 500], 'brides'], [[440, 190], 'maison'], [[-30, 520], 'heritage']]) {
    await t.finger.tap(...at(spot)); await t.wait(500); r.ok(`${spot} opens ${want}`, (await t.view()) === want, await t.view()); await t.page.goBack(); await t.wait(450);
  }
  await t.finger.tap(...at([60, 1150])); await t.wait(400); r.ok('the empty lower left opens nothing', (await t.view()) === 'home', await t.view());
});
await run('held finger', async (t) => {
  const [x, y] = await t.at('heritage'); const before = await cap(t); await t.finger.down(x, y); const early = await cap(t); const [named, after] = await comes(t, 'The Heritage');
  await t.wait(1200); const still = [await t.view(), await cap(t)]; await t.finger.up(); await t.wait(500);
  r.ok('held: no name at once, then the name, waits, opens on lifting', early === before && named === 'The Heritage' && still[0] === 'home' && still[1] === 'The Heritage' && (await t.view()) === 'heritage', { early, named, after, still, view: await t.view() });
});
await run('slide along', async (t) => {
  const a = await t.at('heritage'), c = await t.at('methodology'), m = await t.at('brides'), names = new Set(); await t.finger.down(...a); names.add((await comes(t, 'The Heritage'))[0]);
  await t.finger.slide(a, m, 20); names.add((await comes(t, 'Kirthi Brides'))[0]); await t.finger.slide(m, c, 20); names.add((await comes(t, 'Our Methodology'))[0]); await t.wait(240);
  const y0 = await t.page.evaluate(() => scrollY); await t.finger.up(); await t.wait(500);
  r.ok('slide: heritage, brides, methodology, and lifting opens the last', [...names].join() === 'The Heritage,Kirthi Brides,Our Methodology' && (await t.view()) === 'methodology' && y0 === 0, { names: [...names], view: await t.view(), y0 });
});
await run('swipe that scrolls', async (t) => {
  const [x, y] = await t.at('boutique'), names = [], h = await t.page.evaluate(() => document.documentElement.scrollHeight);
  await t.page.evaluate(() => { window.__names = new Set(); new MutationObserver(() => window.__names.add(document.querySelector('[data-pn-title]').textContent)).observe(document.querySelector('[data-pn-title]'), { childList: true, characterData: true, subtree: true }); });
  t.finger.down(x, y); await t.finger.sleep(20);                                  // a finger that swipes does not rest first
  await t.finger.slide([x, y], [x + 8, y - 252], 14); await t.finger.up(); await t.wait(600); names.push(...(await t.page.evaluate(() => [...window.__names])), await cap(t));
  const s = await t.page.evaluate(() => [scrollY, document.documentElement.dataset.view, document.querySelector('[data-pn-title]').textContent]);
  r.ok('swipe scrolls, opens nothing, names nothing', s[0] > 100 && s[1] === 'home' && new Set(names).size === 1 && s[2].startsWith('Choose'), { s, names: [...new Set(names)], h });
});
await run('slip', async (t) => {
  const [x, y] = await t.at('journal'); await t.finger.down(x, y); await t.wait(30); await t.finger.move(x + 5, y - 4); await t.wait(20); await t.finger.move(x + 8, y - 5); await t.wait(30); await t.finger.up(); await t.wait(500);
  r.ok('a slip of 9 px still opens', (await t.view()) === 'journal', await t.view());
});
await run('flick', async (t) => {
  const [x, y] = await t.at('heritage'); t.finger.down(x, y); await t.finger.sleep(16); await t.finger.slide([x, y], [x + 144, y + 6], 6, 12); await t.finger.up(); await t.wait(500);
  r.ok('a sideways flick opens nothing and lets go', (await t.view()) === 'home' && (await cap(t)).startsWith('Choose'), [await t.view(), await cap(t)]);
});
await run('slide off', async (t) => {
  const [x, y] = await t.at('methodology'); await t.finger.down(x, y); const [n] = await comes(t, 'Our Methodology'); await t.finger.slide([x, y], [x + 45, y - 60], 12); const [off] = await comes(t, 'Choose a part of the necklace.'); await t.finger.up(); await t.wait(400);
  r.ok('sliding off cancels', n === 'Our Methodology' && off.startsWith('Choose') && (await t.view()) === 'home', [n, off, await t.view()]);
});
await run('two fingers', async (t) => {
  const [x, y] = await t.at('boutique'); await t.finger.down(x, y); await t.wait(30); await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }, { x: x + 60, y: y - 60, id: 1 }] }); await t.wait(60); await t.finger.up(); await t.wait(400);
  r.ok('a second finger lets go', (await t.view()) === 'home' && (await cap(t)).startsWith('Choose'), [await t.view(), await cap(t)]);
});
await b.close(); r.end();
