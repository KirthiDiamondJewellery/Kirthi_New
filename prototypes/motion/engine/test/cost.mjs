// What one tap costs on the page's thread, by function. usage: node test/cost.mjs [--part boutique] [--cpu 4] [--ms 500]
import { chromium, phone, opt } from './lib.mjs';
setTimeout(() => process.exit(2), 50000).unref();
const b = await chromium.launch(), t = await phone(b, { cpu: +opt('cpu', 4), dpr: 2 }), part = opt('part', 'boutique');
const trace = []; await t.cdp.send('Profiler.enable'); await t.cdp.send('Profiler.setSamplingInterval', { interval: 200 });
t.cdp.on('Tracing.dataCollected', (e) => trace.push(...e.value)); await t.cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'blink.user_timing', 'disabled-by-default-devtools.timeline'] } });
await t.cdp.send('Profiler.start'); const p = await t.at(part); await t.finger.tap(...p); await t.wait(+opt('ms', 500)); const { profile } = await t.cdp.send('Profiler.stop');
const done = new Promise((ok) => t.cdp.once('Tracing.tracingComplete', ok)); await t.cdp.send('Tracing.end'); await done; await b.close();
const self = {}, by = new Map(profile.nodes.map((n) => [n.id, n])); profile.samples.forEach((id, i) => { const n = by.get(id), k = `${n.callFrame.functionName || '(anonymous)'}:${n.callFrame.lineNumber}`; self[k] = (self[k] ?? 0) + profile.timeDeltas[i] / 1000; });
console.log('functions, ms of their own:', Object.entries(self).sort((a, c) => c[1] - a[1]).filter(([k]) => !/idle|program/.test(k)).slice(0, 14).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' | '));
const pid = trace.filter((e) => e.name === 'EventDispatch' && e.args.data?.type === 'pointerup')[0]; if (!pid) { console.log('no pointerup'); process.exit(); }
const main = trace.filter((e) => e.pid === pid.pid && e.tid === pid.tid && e.ph === 'X' && e.ts >= pid.ts && e.ts < pid.ts + 260000), want = ['EventDispatch', 'Layout', 'UpdateLayoutTree', 'PrePaint', 'Paint', 'Layerize', 'Commit', 'Decode Image', 'ImageDecodeTask', 'FireAnimationFrame', 'RunMicrotasks', 'FunctionCall', 'ParseHTML', 'UpdateLayerTree', 'IntersectionObserverController::computeIntersections', 'HitTest'];
console.log('after the finger lifted (from, ms):', main.filter((e) => want.includes(e.name) && e.dur > 700).map((e) => `${e.name}${e.args.data?.type ? ':' + e.args.data.type : ''} ${((e.ts - pid.ts) / 1000).toFixed(0)}+${(e.dur / 1000).toFixed(1)}`).join(' | '));
