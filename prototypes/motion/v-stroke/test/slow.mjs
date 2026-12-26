// First paint, largest paint and layout shift on a slow connection (1.6 Mbit/s, 150 ms) with the processor held back four times. usage: node test/slow.mjs <url> [hash] [--files] [--host]
import { chromium, host } from './lib.mjs';
if (process.argv.includes('--host')) process.argv[2] = await host(process.argv[2]);
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 55000 * (process.env.LONG ?? 1)).unref();
const [url, ...hashes] = process.argv.slice(2).filter((a) => !a.startsWith('--')), b = await chromium.launch();
for (const h of hashes.length ? hashes : ['', '#/boutique']) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), p = await c.newPage(), cdp = await c.newCDPSession(p);
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.addInitScript(() => { window.__p = { lcp: [], shift: 0 }; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__p.lcp.push([Math.round(e.startTime), e.element?.tagName + '.' + (e.element?.className || ''), Math.round(e.size)]))).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__p.shift += e.value))).observe({ type: 'layout-shift', buffered: true }); });
  await p.goto(url + h); await p.waitForTimeout(6000);
  console.log(h || 'home', JSON.stringify(await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { html: `${Math.round(n.responseEnd)} ms, ${Math.round(n.transferSize / 1024)} KB`, paint: performance.getEntriesByType('paint').map((e) => `${e.name} ${Math.round(e.startTime)}`), ...window.__p, pieces: 'pieces' in document.querySelector('.ground > .picture').dataset, drawing: 'drawing' in document.querySelector('.ground > .picture').dataset }; })));
  if (process.argv.includes('--files')) console.log(await p.evaluate(() => performance.getEntriesByType('resource').map((r) => `   ${String(Math.round(r.startTime)).padStart(5)} to ${String(Math.round(r.responseEnd)).padStart(5)}  ${String(Math.round(r.transferSize / 1024)).padStart(4)} KB  ${r.initiatorType.padEnd(6)} ${r.name.split('/').slice(3).join('/').slice(0, 70)}`).join('\n')));
  await c.close();
}
await b.close(); process.exit(0);
