// Drives each built direction at phone width: every page, the menu, the enquiry
// sheet, the viewer. Fails on console errors, horizontal scroll or dead controls.
// Usage: node check.mjs [a b c d] [--shots <dir>]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2);
const shotIdx = args.indexOf('--shots');
const shots = shotIdx >= 0 ? args[shotIdx + 1] : null;
const dirs = args.filter((a) => /^[a-d]$/.test(a));
const todo = (dirs.length ? dirs : ['a', 'b', 'c', 'd']).filter((k) => fs.existsSync(path.join(here, `${k}.html`)));
if (shots) fs.mkdirSync(shots, { recursive: true });

const browser = await chromium.launch();
let failed = 0;
const fail = (k, msg) => { failed++; console.log(`FAIL ${k}: ${msg}`); };

for (const k of todo) {
  for (const width of [360, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('file://' + path.join(here, `${k}.html`));
    await page.waitForTimeout(400);
    const snap = async (name) => shots && width === 390 && page.screenshot({ path: path.join(shots, `${k}-${name}.png`) });

    for (const name of ['home', 'boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal', 'piece', 'article']) {
      await page.evaluate((n) => { location.hash = '#/' + n; }, name);
      await page.waitForTimeout(700);
      const info = await page.evaluate(() => ({
        view: document.documentElement.dataset.view,
        visible: [...document.querySelectorAll('[data-page]')].filter((p) => !p.hidden).length,
        h1: [...document.querySelectorAll('[data-page]:not([hidden]) h1')].length,
        hscroll: document.documentElement.scrollWidth > innerWidth + 1,
        small: [...document.querySelectorAll('[data-page]:not([hidden]) a, [data-page]:not([hidden]) button, .bar a, .bar button, header button, footer button')]
          .filter((e) => e.offsetParent && !e.closest('p, li p, .prose, td, dd'))
          .map((e) => ({ t: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 24), h: Math.round(e.getBoundingClientRect().height) }))
          .filter((e) => e.h > 0 && e.h < 44),
        height: document.documentElement.scrollHeight,
      }));
      if (info.view !== name || info.visible !== 1) fail(k, `${name}@${width}: router shows ${info.view}, ${info.visible} pages visible`);
      if (info.h1 !== 1) fail(k, `${name}@${width}: ${info.h1} h1 elements`);
      if (info.hscroll) fail(k, `${name}@${width}: horizontal scroll`);
      if (info.small.length) fail(k, `${name}@${width}: touch targets under 44px: ${JSON.stringify(info.small.slice(0, 5))}`);
      await snap(`${name}-0`);
      for (let i = 1; i <= 3; i++) {
        await page.evaluate((f) => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), i / 3);
        await page.waitForTimeout(450);
        await snap(`${name}-${i}`);
      }
      await page.evaluate(() => scrollTo(0, 0));
    }

    // Menu: opens as a modal dialog, Escape closes it.
    await page.evaluate(() => { location.hash = '#/home'; });
    await page.waitForTimeout(500);
    await page.locator('[data-open="menu"]').first().click();
    await page.waitForTimeout(700);
    if (!(await page.evaluate(() => document.getElementById('menu').open))) fail(k, `menu did not open @${width}`);
    await snap('menu');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    if (await page.evaluate(() => document.getElementById('menu').open)) fail(k, `menu did not close on Escape @${width}`);

    // Sheet: opens, validates, submits, closes.
    await page.locator('[data-open="enquire"]:visible').first().click();
    await page.waitForTimeout(700);
    if (!(await page.evaluate(() => document.getElementById('enquire').open))) fail(k, `sheet did not open @${width}`);
    await snap('sheet');
    await page.locator('#enquire button[type="submit"]').click();
    if (await page.evaluate(() => document.querySelector('#enquire form').dataset.sent !== undefined)) fail(k, 'empty form was accepted');
    await page.fill('#enquire [name="name"]', 'Test Visitor');
    await page.fill('#enquire [name="phone"]', '+91 90000 00000');
    await page.locator('#enquire button[type="submit"]').click();
    await page.waitForTimeout(300);
    if (!(await page.evaluate(() => document.querySelector('#enquire form').dataset.sent !== undefined))) fail(k, 'valid form was not accepted');
    await page.locator('#enquire .sent [data-close]').click();
    await page.waitForTimeout(600);
    if (await page.evaluate(() => document.getElementById('enquire').open)) fail(k, 'sheet did not close');

    // Viewer: opens from the piece gallery.
    await page.evaluate(() => { location.hash = '#/piece'; });
    await page.waitForTimeout(700);
    await page.locator('[data-page="piece"] .gallery .slot').first().click();
    await page.waitForTimeout(500);
    if (!(await page.evaluate(() => document.getElementById('viewer').open))) fail(k, 'viewer did not open');
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(200);
    await snap('viewer');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    if (errors.length) fail(k, `console errors @${width}: ${errors.slice(0, 3).join(' | ')}`);
    await ctx.close();
  }
  console.log(`checked ${k}`);
}
await browser.close();
console.log(failed ? `${failed} failure(s)` : 'all checks passed');
process.exit(failed ? 1 : 0);
