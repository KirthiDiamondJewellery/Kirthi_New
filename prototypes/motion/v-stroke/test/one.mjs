// One picture of one page: node test/one.mjs <hash> <out.png> [--w 1440] [--h 900] [--scroll n] [--eval "js"]
import { createRequire } from 'node:module'; const { chromium } = createRequire('/home/user/kirthi_new/')('playwright');
const [hash, out, ...rest] = process.argv.slice(2), opt = (n, d) => { const i = rest.indexOf('--' + n); return i < 0 ? d : rest[i + 1]; }, w = +opt('w', 1440), h = +opt('h', 900);
const b = await chromium.launch(), c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 900, hasTouch: w < 900, deviceScaleFactor: +opt('dpr', 1) }), p = await c.newPage();
p.on('pageerror', (e) => console.log('ERROR', String(e)));
await p.goto((process.env.URL ?? 'http://localhost:4300/plain.html') + hash); await p.waitForFunction(() => window.__stones !== undefined); await p.waitForTimeout(1200);
if (opt('scroll')) { await p.evaluate((y) => scrollTo(0, y), +opt('scroll')); await p.waitForTimeout(300); }
if (opt('eval')) console.log(JSON.stringify(await p.evaluate(opt('eval')), null, 1));
if (out !== '-') await p.screenshot({ path: out }); await b.close();
