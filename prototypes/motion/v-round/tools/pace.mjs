// The speed of the ribbon's two ends as they really run, from the ribbon the version itself has laid: node tools/pace.mjs <address> [parts] [--w 390 --h 844]
import { createRequire } from 'node:module'; const { chromium } = createRequire('/home/user/kirthi_new/')('playwright');
const url = process.argv[2], a = process.argv, opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : +a[i + 1]; }, parts = (a[3] && !a[3].startsWith('--') ? a[3] : 'boutique,custom,brides,methodology,heritage,maison,journal').split(',');
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 55000).unref();
const b = await chromium.launch(), w = opt('w', 390), c = await b.newContext({ viewport: { width: w, height: opt('h', 844) }, isMobile: w < 900, hasTouch: w < 900 }), p = await c.newPage(); await p.addInitScript(() => { sessionStorage.visit = 1; });
await p.goto(url); await p.waitForFunction(() => window.__stones !== undefined && window.__gold); await p.waitForTimeout(250);
await p.evaluate(() => { const way = __gold.way; __gold.way = (...a) => (window.__last = way(...a)); });
for (const part of parts) {
  await p.evaluate((n) => { location.hash = '#/' + n; }, part); await p.waitForTimeout(300);
  console.log(part.padEnd(12), await p.evaluate(() => {
    const t = window.__last, L = t.length, N = 1040, u0 = t.start(), head = [], tail = []; for (let ms = 0; ms <= N; ms += 5) { t.show(Math.min(0.99999, u0 + ms / N)); const [a, b] = t.stretch(); tail.push(a * L); head.push(b * L); } t.show(1);
    const v = (E) => E.slice(1).map((x, i) => (x - E[i]) / 5 * 1000), H = v(head), T = v(tail), at = (V) => V.reduce((m, x, i) => (x > V[m] ? i : m), 0), i = at(H), j = at(T), end = H.findLastIndex((x) => x > 5) * 5;
    const long = Math.max(...head.map((h, k) => h - tail[k]));
    return `way ${Math.round(L)} px, out at once ${Math.round(long)} | head: ${Math.round(head.at(-1) - head[0])} px in ${end} ms, at most ${Math.round(H[i])} px/s at ${i * 5} ms | every 100 ms: ${Array.from({ length: 10 }, (_, k) => Math.round(H[Math.min(H.length - 1, k * 20)])).join(' ')} | tail at most ${Math.round(T[j])} at ${j * 5}`;
  }));
}
await b.close(); process.exit(0);
