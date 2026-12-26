// What the browser does during the very first touch of somebody who comes again: the longest events of every thread. usage: node test/firsttrace.mjs [--part methodology] [--ms 130]
import { chromium, phone, opt } from './lib.mjs';
const part = opt('part', 'methodology'), ms = +opt('ms', 130); setTimeout(() => process.exit(2), 40000).unref();
const b = await chromium.launch(), t = await phone(b), p = await t.at(part), ev = []; await t.wait(400);
await t.page.evaluate(() => addEventListener('pointerdown', () => performance.mark('finger'), { capture: true, once: true }));
t.cdp.on('Tracing.dataCollected', (d) => ev.push(...d.value));
await t.cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'blink.user_timing', 'cc', 'gpu', 'viz', 'disabled-by-default-devtools.timeline', 'toplevel', '__metadata'] } });
await t.finger.down(...p); await t.wait(400); const end = new Promise((ok) => t.cdp.once('Tracing.tracingComplete', ok)); await t.cdp.send('Tracing.end'); await end;
const t0 = ev.find((e) => e.name === 'finger')?.ts, names = {}; for (const e of ev) if (e.name === 'thread_name') names[`${e.pid}:${e.tid}`] = e.args.name;
const by = {}; for (const e of ev) if (e.ph === 'X' && e.dur > 3000 && e.ts > t0 - 20000 && e.ts < t0 + ms * 1000) (by[names[`${e.pid}:${e.tid}`] ?? `${e.pid}:${e.tid}`] ??= []).push(e);
for (const [k, l] of Object.entries(by)) { console.log('##', k); for (const e of l.sort((a, c) => a.ts - c.ts).slice(0, 26)) console.log('  at', ((e.ts - t0) / 1000).toFixed(1).padStart(6), 'for', (e.dur / 1000).toFixed(1).padStart(6), e.name, JSON.stringify(e.args?.data ?? e.args ?? {}).slice(0, 110)); }
await b.close(); process.exit(0);
