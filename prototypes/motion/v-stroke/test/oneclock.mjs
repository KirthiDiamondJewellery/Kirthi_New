// Do the words of a change begin with its edge? The browser starts every movement by itself, and on a busy phone some of them frames later than the others: then the old words would still stand
// when the light page has reached them. For n changes there and back this compares the beginnings. usage: URL=... node test/oneclock.mjs [--n 20] [--cpu 4] [--wide] [--deep: between home and a page that was left far down]
import { chromium, phone, report, opt } from './lib.mjs';
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 57000 * (process.env.LONG ?? 1)).unref();
const b = await chromium.launch(), r = report(), wide = !!opt('wide', false), n = +opt('n', 20), t = await phone(b, { ...(wide ? { wide, w: 1440, h: 900 } : {}), cpu: +opt('cpu', 1) });
await t.page.evaluate(() => {
  const late = (window.__late = []), ground = document.querySelector('.ground'); let had = null;
  (function look() {
    const edge = ground.getAnimations()[0];
    if (edge && edge !== had && edge.startTime != null) {
      const words = document.getAnimations().filter((a) => a.id === 'words' && a.effect.getKeyframes().some((k) => +k.opacity));      // not those that only keep a word away
      if (words.length && words.every((a) => a.startTime != null)) { had = edge; late.push([document.documentElement.dataset.view, ...words.map((a) => Math.round(a.startTime - edge.startTime))]); if (words.some((a) => Math.abs(a.startTime - edge.startTime) > 1)) (window.__more ??= []).push(`${document.documentElement.dataset.view}: edge began ${edge.startTime.toFixed(1)}, ${edge.playState}${edge.pending ? ' pending' : ''}, at ${(+edge.currentTime).toFixed(1)} of ${edge.effect.getTiming().duration}; now ${document.timeline.currentTime.toFixed(1)}; words ${words.map((a) => `${a.effect.target.className || a.effect.target.localName} ${a.startTime.toFixed(1)} ${a.playState} ${a.effect.getTiming().delay}+${a.effect.getTiming().duration} ${a.effect.getKeyframes().map((k) => k.opacity).join('>')}`).join(', ')}`); }
    }
    requestAnimationFrame(look);
  })();
});
const parts = ['boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal'];
if (opt('deep', false)) {
  const tap = async (at) => (wide ? t.page.mouse.click(...at) : t.finger.tap(...at, 50));
  await tap(await t.at('brides')); await t.wait(1500); await t.page.evaluate(() => scrollTo(0, 1200)); await t.wait(200); await tap(await t.mid('.wordmark')); await t.wait(1300);
  for (let i = 0; i < n; i++) { await t.page.goBack(); await t.wait(i % 3 ? 900 : 150); await t.page.goForward(); await t.wait(900); }
} else for (let i = 0; i < n; i++) { const at = await t.at(parts[i % 7]); if (wide) await t.page.mouse.click(...at); else await t.finger.tap(...at, 50); await t.wait(i % 3 ? 1300 : 200); await t.page.goBack(); await t.wait(1100); }
const late = await t.page.evaluate(() => window.__late), off = late.map(([v, ...w]) => [v, Math.max(...w.map(Math.abs))]), bad = off.filter(([, x]) => x > 1);
r.ok(`${late.length} changes: the words begin with their edge`, !bad.length && late.length > n, bad.length ? `${bad.length} did not: ${bad.map(([v, x]) => `${v} ${x} ms`).join(', ')}` : '');
for (const m of await t.page.evaluate(() => window.__more ?? [])) console.log('     ' + m);
if (t.errors.length) r.ok('no errors', false, t.errors); await b.close(); r.end(); process.exit();
