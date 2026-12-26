// How long the first answer to a finger takes, and what it costs. usage: node test/answer.mjs [--cpu 1]
import { chromium, phone, opt } from './lib.mjs';
setTimeout(() => process.exit(2), 50000).unref();
const b = await chromium.launch(), t = await phone(b, { cpu: +opt('cpu', 1) });
await t.page.evaluate(() => {
  window.__log = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__log.push(['long task', Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask' });
  addEventListener('pointerdown', (e) => { const t0 = performance.now(); window.__log.push(['down, late by', Math.round(t0 - e.timeStamp)]); let n = 0; const f = (x) => { window.__log.push([`frame ${++n} after`, Math.round(performance.now() - e.timeStamp)]); if (n < 14) requestAnimationFrame(f); }; requestAnimationFrame(f); }, true);
  new MutationObserver(() => window.__log.push(['name', Math.round(performance.now()), document.querySelector('[data-pn-title]').textContent])).observe(document.querySelector('[data-pn-title]'), { childList: true });
});
for (const part of ['methodology', 'heritage']) { await t.page.evaluate(() => (window.__log = [['---', Math.round(performance.now())]])); const [x, y] = await t.at(part); t.finger.down(x, y); await t.finger.sleep(400); await t.finger.move(x + 5, y + 90).catch(() => {}); await t.wait(300); console.log(part, JSON.stringify(await t.page.evaluate(() => window.__log))); await t.finger.up(); await t.wait(900); if ((await t.view()) !== 'home') { await t.page.goBack(); await t.wait(1200); } }
await b.close();
