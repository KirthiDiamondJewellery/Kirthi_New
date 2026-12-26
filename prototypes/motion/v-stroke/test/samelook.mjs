// Does the canvas at rest look like the plain picture? Two pictures of home, one with each. usage: node test/samelook.mjs
import { chromium, phone } from './lib.mjs';
setTimeout(() => process.exit(2), 50000).unref();
const b = await chromium.launch();
for (const dpr of [1, 2, 2.625]) {
  const t = await phone(b, { dpr }); await t.wait(500); await t.page.screenshot({ path: `film/warm/plain-${dpr}.png` });
  await t.page.evaluate(() => document.querySelector('.ground > .picture').setAttribute('data-pieces', '')); await t.wait(150); await t.page.screenshot({ path: `film/warm/canvas-${dpr}.png` }); await t.ctx.close();
}
await b.close(); process.exit(0);
