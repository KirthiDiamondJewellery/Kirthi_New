// How much work one change is for the page's own thread, in the thread's own time: what other programs do on this machine is hardly in it. So two versions can be
// compared even while others work, which timing.mjs cannot do.
// usage: URL=http://localhost:4331/held.html node test/effort.mjs [scene ...] [--n 4] [--slow 4] [--wide]      scene: tap:<part>, back:<part>, menu. Left out: tap:boutique back:boutique
//   the change   the longest task of all: the new page is put in place, go() of the version is called. Over 50 ms is a long task, over 200 the answer comes late
//   then         the longest of the others, and the middle one of the frames. 16.7 ms is what there is at 60 pictures a second
//   copying      this machine has no graphics chip, so the canvases are handed over pixel by pixel, once a frame. On a phone the chip does it: that is why it stands by itself
//   Of all runs the least counts: others can only add to it. Everything is multiplied by --slow, as if the phone were that much slower than this machine
import { chromium, phone, opt } from './lib.mjs';
const n = +opt('n', 4), slow = +opt('slow', 4), wide = !!opt('wide', false), named = process.argv.slice(2).filter((a) => /^(tap|back):|^menu$/.test(a));
setTimeout(() => { console.log('TIMED OUT'); process.exit(2); }, 100000 * (process.env.LONG ?? 1)).unref();
const b = await chromium.launch(), mid = (l) => [...l].sort((x, y) => x - y)[l.length >> 1];
for (const scene of named.length ? named : ['tap:boutique', 'back:boutique']) {
  const all = [], [what, part] = scene.split(':');
  for (let i = 0; i < n; i++) {
    const t = await phone(b, wide ? { wide, w: 1440, h: 900 } : { dpr: 2 }), touch = (p) => (wide ? t.page.mouse.click(...p) : t.finger.tap(...p)), trace = [], done = new Promise((ok) => t.cdp.once('Tracing.tracingComplete', ok));
    if (what === 'back') { await touch(await t.at(part)); await t.wait(1500); }
    const p = what === 'menu' ? await t.mid('.menu-btn') : what === 'back' ? await t.mid('.wordmark') : await t.at(part);
    t.cdp.on('Tracing.dataCollected', (e) => trace.push(...e.value));
    await t.cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'toplevel'] } });
    await touch(p); await t.wait(1700); await t.cdp.send('Tracing.end'); await done;
    const up = trace.find((e) => e.name === 'EventDispatch' && e.args.data?.type === 'pointerup'), mine = trace.filter((e) => e.pid === up.pid && e.tid === up.tid && e.ph === 'X' && e.tdur !== undefined);
    const holds = (k, e) => e.ts >= k.ts && e.ts <= k.ts + k.dur, copy = (k) => mine.filter((e) => e.name === 'Commit' && holds(k, e)).reduce((s, e) => s + e.tdur, 0), own = (k) => k.tdur - copy(k);
    const tasks = mine.filter((e) => e.name === 'RunTask' && e.ts + e.dur >= up.ts && e.ts < up.ts + 1.6e6), drawn = new Set(tasks.filter((k) => mine.some((e) => e.name === 'FireAnimationFrame' && holds(k, e)))), f = [...drawn].map(own);
    const [change, then] = tasks.map(own).sort((x, y) => y - x); all.push({ change, then, frame: mid(f), copy: mid([...drawn].map(copy)) });
    if (t.errors.length) console.log(t.errors); await t.ctx.close();
  }
  const m = (k) => { const v = (Math.min(...all.map((a) => a[k]).filter(Number.isFinite)) / 1000) * slow; return Number.isFinite(v) ? v.toFixed(0) : 'none'; };
  console.log(`${scene}, ${slow} times slower: the change ${m('change')} ms · then at most ${m('then')}, a frame ${m('frame')} · copying ${m('copy')} a frame${all.some((a) => !Number.isFinite(a.frame)) ? `   (${all.filter((a) => Number.isFinite(a.frame)).length} of ${n} runs drew anything: the machine is too busy)` : ''}`);
}
await b.close(); process.exit();
