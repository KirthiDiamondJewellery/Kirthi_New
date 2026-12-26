// When are the page's own typefaces there, and when is the first text painted? usage: node test/fonts.mjs <url> ... [--cpu=4]
import { chromium } from './lib.mjs';
setTimeout(() => process.exit(2), 50000).unref();
const cpu = +(process.argv.find((a) => a.startsWith('--cpu='))?.slice(6) ?? 1), b = await chromium.launch();
for (const url of process.argv.slice(2).filter((a) => !a.startsWith('--'))) for (let i = 0; i < 3; i++) { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await c.newPage(); if (cpu > 1) await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await p.addInitScript(() => { window.__f = []; document.fonts.addEventListener('loading', () => __f.push('begins ' + Math.round(performance.now()))); document.fonts.addEventListener('loadingdone', (e) => __f.push('done ' + Math.round(performance.now()) + ' ' + e.fontfaces.map((f) => f.family.replaceAll('"', '')).join('+'))); });
  await p.goto(url); await p.waitForTimeout(2500); console.log(url.split('/').pop(), await p.evaluate(() => [performance.getEntriesByType('paint').map((e) => Math.round(e.startTime)).join(' '), ...__f].join(' | '))); await c.close(); }
await b.close(); process.exit(0);
