// What the task costs in which the finger lifts, by function: with everything a function calls (all) and by itself (own). Build with READABLE=1 to have names. usage: URL=... node test/lift.mjs [--part boutique] [--n 5] [--again: the second time in this visit]
import { chromium, phone, opt } from './lib.mjs';
setTimeout(() => process.exit(2), 58000).unref();
const b = await chromium.launch(), n = +opt('n', 5), all = {}, own = {}, kinds = {}; let took = 0;
for (let i = 0; i < n; i++) {
  const t = await phone(b, { dpr: 2 }), trace = []; if (opt('again', false)) { await t.finger.tap(...(await t.at(opt('part', 'boutique')))); await t.wait(1400); await t.finger.tap(...(await t.mid('.wordmark'))); await t.wait(1200); } await t.cdp.send('Profiler.enable'); await t.cdp.send('Profiler.setSamplingInterval', { interval: 100 });
  t.cdp.on('Tracing.dataCollected', (e) => trace.push(...e.value)); await t.cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'toplevel', 'v8', 'disabled-by-default-v8.compile', 'blink', 'cc'] } });
  await t.cdp.send('Profiler.start'); await t.finger.tap(...(await t.at(opt('part', 'boutique')))); await t.wait(400); const { profile } = await t.cdp.send('Profiler.stop');
  const done = new Promise((ok) => t.cdp.once('Tracing.tracingComplete', ok)); await t.cdp.send('Tracing.end'); await done;
  const up = trace.find((e) => e.name === 'EventDispatch' && e.args.data?.type === 'pointerup'), task = trace.find((e) => e.name === 'RunTask' && e.pid === up.pid && e.tid === up.tid && e.ts <= up.ts && e.ts + e.dur >= up.ts); took += task.tdur / 1000 / n;
  // the browser's own events in that task, each without what lies inside it
  const mine = trace.filter((e) => e.pid === up.pid && e.tid === up.tid && e.ph === 'X' && e.tdur !== undefined && e.ts >= task.ts && e.ts + e.dur <= task.ts + task.dur).sort((x, y) => x.ts - y.ts || y.dur - x.dur), open = [];
  for (const e of mine) { while (open.length && open.at(-1).ts + open.at(-1).dur < e.ts + e.dur) open.pop(); if (open.length) kinds[open.at(-1).name] -= e.tdur / 1000 / n; kinds[e.name] = (kinds[e.name] ?? 0) + e.tdur / 1000 / n; open.push(e); }
  const by = new Map(profile.nodes.map((x) => [x.id, x])), parent = new Map(); for (const x of profile.nodes) for (const c of x.children ?? []) parent.set(c, x.id);
  const name = (x) => `${x.callFrame.functionName || '(no name)'}:${x.callFrame.lineNumber + 1}`; let at = profile.startTime;
  profile.samples.forEach((id, k) => { at += profile.timeDeltas[k]; if (at < task.ts || at > task.ts + task.dur) return; const d = profile.timeDeltas[k] / 1000 / n, seen = new Set(); own[name(by.get(id))] = (own[name(by.get(id))] ?? 0) + d; for (let x = id; x; x = parent.get(x)) { const s = name(by.get(x)); if (!seen.has(s)) { seen.add(s); all[s] = (all[s] ?? 0) + d; } } });
  await t.ctx.close();
}
const top = (o, k) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, k).map(([s, v]) => `${s} ${v.toFixed(1)}`).join(' | ');
console.log(`the task: ${took.toFixed(1)} ms of the thread's own time\nall: ${top(all, 34)}\nown: ${top(own, 22)}\nthe browser: ${top(kinds, 24)}`); await b.close(); process.exit();
