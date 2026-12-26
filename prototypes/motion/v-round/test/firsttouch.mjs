// The very first touch on a fresh page: how long is its longest frame, and which functions take the time? usage: node test/firsttouch.mjs [--n 4] [--cpu 1] [--part methodology]
import { chromium, phone, opt } from './lib.mjs';
const n = +opt('n', 4), cpu = +opt('cpu', 1), part = opt('part', 'methodology'); setTimeout(() => process.exit(2), 55000).unref();
const b = await chromium.launch();
for (let i = 0; i < n; i++) {
  const t = await phone(b, { cpu, seen: i % 2 === 0 }), p = await t.at(part); await t.wait(i % 2 ? 1500 : 200);          // every second time a first visit, whose opening is over by then
  await t.page.evaluate(() => { window.__f = []; addEventListener('pointerdown', (e) => { const f = () => { __f.push(performance.now() - e.timeStamp); if (__f.length < 10) requestAnimationFrame(f); }; requestAnimationFrame(f); }, { capture: true, once: true }); });
  await t.cdp.send('Profiler.enable'); await t.cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await t.cdp.send('Profiler.start');
  await t.finger.down(...p); await t.wait(260); const { profile } = await t.cdp.send('Profiler.stop');
  const by = {}, node = Object.fromEntries(profile.nodes.map((x) => [x.id, x])); profile.samples.forEach((s, k) => { const f = node[s].callFrame; if (/^\((idle|program|root)/.test(f.functionName) && f.functionName !== '(program)') return; const key = `${f.functionName || 'nameless'}:${f.lineNumber}:${f.columnNumber}`; by[key] = (by[key] ?? 0) + (profile.timeDeltas[k] ?? 0) / 1000; });
  const f = await t.page.evaluate(() => __f.map(Math.round)); await t.finger.up(); await t.ctx.close();
  console.log(i % 2 ? 'first visit' : 'come again', 'frames at', f.join(' '), '| longest', Math.max(...f.map((x, k) => x - (f[k - 1] ?? 0))), '|', Object.entries(by).sort((a, c) => c[1] - a[1]).slice(0, 7).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '));
}
await b.close(); process.exit(0);
