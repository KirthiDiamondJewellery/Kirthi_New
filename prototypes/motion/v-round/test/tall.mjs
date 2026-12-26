// How tall is a page while it loads, and which of its parts grow? usage: node test/tall.mjs '#/boutique'
import { chromium, URL } from './lib.mjs';
setTimeout(() => process.exit(2), 40000).unref();
const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
await page.addInitScript(() => { window.__h = []; const f = () => { const m = document.querySelector('[data-page]:not([hidden]) .paper') ?? document.querySelector('[data-page]:not([hidden])'); __h.push([Math.round(performance.now()), document.readyState, document.documentElement.scrollHeight, scrollY, m ? [...m.children].map((c) => `${c.className || c.tagName}:${c.offsetHeight}`).join(' ') : '']); if (__h.length < 60) requestAnimationFrame(f); }; requestAnimationFrame(f); });
await page.goto(URL + (process.argv[2] ?? '#/boutique')); await page.waitForTimeout(1500);
let last = ''; for (const l of await page.evaluate(() => __h)) { const k = l.slice(1).join(); if (k !== last) console.log(l.join(' | ').slice(0, 420)); last = k; } await b.close(); process.exit(0);
