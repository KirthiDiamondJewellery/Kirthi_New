// Gold's table of the parts against where the stones really are: node test/register.mjs      (needs example.html: node build.mjs test/versions/example.js)
import { createRequire } from 'node:module'; const { chromium } = createRequire('/home/user/kirthi_new/')('playwright');
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } });
p.on('pageerror', (e) => console.log('ERROR', String(e)));
await p.goto((process.env.URL ?? 'http://localhost:4300/example.html')); await p.waitForFunction(() => window.__stones); await p.waitForTimeout(1800);
const table = Function('return ' + (await import('node:fs')).readFileSync(new URL('../src/motion/gold.js', import.meta.url), 'utf8').match(/const PARTS = (\{.*?\});/)[1])();
for (const [s, [x, y]] of Object.entries(table)) {
  const home = await p.evaluate((s) => window.__stones.where(s), s);
  await p.evaluate((s) => { location.hash = '#/' + s; }, s); await p.waitForTimeout(300);
  const page = await p.evaluate((s) => window.__stones.where(s), s);
  await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForTimeout(200);
  console.log(s.padEnd(12), 'gold', x, y, ' at home', home.x.toFixed(1), home.y.toFixed(1), ' off by', Math.hypot(home.x - x, home.y - y).toFixed(1), ' on its page', page.x.toFixed(1), page.y.toFixed(1), 'turn', page.turn.toFixed(3), 'size', page.size.toFixed(2));
}
await b.close();
