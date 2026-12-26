// A version that brings the heading in its own way (section 8 of ENGINE.md): after an interruption the engine's clock runs already, do the version's own movements go by it?   URL=<a version> node test/ownclock.mjs [--cpu 4]
// From home a part is tapped, another one 200 ms later, then the way back in the middle of it. Said is by how many ms the heading's own clock is beside those of the engine (edge, necklace, the other words).
// 'on a new clock': nothing was running yet, all begin by themselves, and the browser may begin them up to three frames apart; with together() (section 8) they are 0 apart
import { chromium, phone, report, opt } from './lib.mjs';
const b = await chromium.launch(), r = report();
// Every movement is written down as it is sent off, and when it is taken off its beginning is kept: so it does not matter how many frames the machine shows
const listen = () => {
  const all = (window.__sent = []), animate = Element.prototype.animate, cancel = Animation.prototype.cancel;
  Animation.prototype.cancel = function () { const w = all.find((x) => x.a === this); if (w) w.began = this.startTime; return cancel.call(this); };
  Element.prototype.animate = function (f, o) { const a = animate.call(this, f, o), w = { a, el: this.tagName + '.' + this.className, id: o?.id ?? '', now: performance.now(), view: document.documentElement.dataset.view }; all.push(w); queueMicrotask(() => { w.running = a.startTime != null; }); return a; };
};
const t = await phone(b, { cpu: +opt('cpu', 1), init: listen });
let taken = 0; const places = {}; for (const p of ['boutique', 'heritage', 'maison', 'journal', 'brides', 'custom']) places[p] = await t.at(p);
const pairs = [['boutique', 'heritage'], ['maison', 'journal'], ['brides', 'custom'], ['heritage', 'boutique']];
for (let i = 0; i < 12 && (i < 4 || taken < 2); i++) {      // on a crowded machine often no picture is shown in between, and then nothing was running yet: more of them until two were taken over
  const [a, c] = pairs[i % 4];
  await t.page.evaluate(() => { window.__sent.length = 0; });
  await t.finger.tap(...places[a]); await t.page.waitForTimeout(130); await t.finger.tap(...places[c]); await t.page.waitForTimeout(130); await t.page.evaluate(() => history.back()); await t.wait(1500);
  const sent = await t.page.evaluate(() => window.__sent.map(({ a, el, id, now, view, began, running }) => ({ el, id, now, view, running, began: began ?? a.startTime })));
  // One change is what is sent off in one go
  const goes = []; for (const s of sent) { const g = goes.at(-1); if (g && s.view === g[0].view && s.now - g.at(-1).now < 60) g.push(s); else goes.push([s]); }
  for (const g of goes) {
    const mine = (s) => /^(H1|SPAN)/.test(s.el) && s.id !== 'words', began = (l) => l.map((s) => s.began).filter((x) => x != null), own = began(g.filter(mine)), engine = began(g.filter((s) => !mine(s))); if (!own.length || !engine.length) continue;
    const running = g.some((s) => /ground/.test(s.el) && s.running), from = Math.min(...engine), to = Math.max(...engine), off = own.map((x) => Math.round(10 * (x > to ? x - to : x < from ? x - from : 0)) / 10); if (running) taken++;
    r.ok(`${g[0].view}, ${running ? 'taken over on the way' : 'on a new clock'}`, off.every((x) => Math.abs(x) <= (running ? 1 : 51)), { off, engine: Math.round(to - from) });
  }
  if ((await t.view()) !== 'home') { await t.page.evaluate(() => { location.hash = '#/'; }); await t.wait(900); }
}
r.ok('changes taken over on the way', taken >= 2, taken); r.ok('no errors', !t.errors.length, t.errors); r.end(); await b.close();
