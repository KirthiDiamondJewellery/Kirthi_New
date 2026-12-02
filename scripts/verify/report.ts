import fs from 'node:fs'
import path from 'node:path'
import type { Result } from './lib'

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)
const label = { pass: 'Passed', fail: 'Failed', waiting: 'Waiting', skipped: 'Not run' }

export function writeReport(dir: string, meta: Record<string, string>, results: Result[]) {
  fs.mkdirSync(dir, { recursive: true })
  const count = (s: string) => results.filter((r) => r.status === s).length
  const summary = { ...meta, passed: count('pass'), failed: count('fail'), waiting: count('waiting'), notRun: count('skipped'), ok: count('fail') === 0 }
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({ summary, results }, null, 2))
  const rows = results.map((r) => `
    <details class="${r.status}"${r.status === 'fail' ? ' open' : ''}>
      <summary><span class="s">${label[r.status]}</span><span class="t">${esc(r.title)}</span><span class="d">${(r.ms / 1000).toFixed(1)}s</span></summary>
      ${r.reason ? `<p class="why">${esc(r.reason)}</p>` : ''}
      ${r.notes.length ? `<pre>${esc(r.notes.join('\n'))}</pre>` : ''}
    </details>`).join('')
  fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Verification report</title>
<style>
:root{color-scheme:light}body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:24px 16px 64px;background:#f2f2ea;color:#1b262d}
main{max-width:860px;margin:auto}h1{font-size:28px;margin:0 0 4px}.meta{color:#46555d;font-size:14px;margin:0 0 20px}
.sum{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 20px}.sum b{padding:8px 14px;border-radius:999px;background:#fff;border:1px solid #cdcdc4;font-weight:600}
.verdict{padding:14px 18px;border-radius:16px;font-weight:600;margin:0 0 20px}.verdict.ok{background:#dcefe2}.verdict.no{background:#f6d9d4}
details{background:#fff;border:1px solid #cdcdc4;border-radius:14px;margin:0 0 8px;overflow:hidden}
summary{display:grid;grid-template-columns:86px 1fr auto;gap:10px;padding:12px 14px;cursor:pointer;min-height:44px;align-items:center}
.s{font-size:13px;font-weight:600}.pass .s{color:#1f6b3a}.fail .s{color:#a3271a}.waiting .s{color:#7a5a12}.skipped .s{color:#46555d}.d{color:#46555d;font-size:13px}
.why{margin:0;padding:0 14px 12px;color:#46555d}pre{margin:0;padding:12px 14px;background:#1b262d;color:#deeef3;font-size:12.5px;white-space:pre-wrap;word-break:break-word;max-height:420px;overflow:auto}
</style><main>
<h1>Verification report</h1>
<p class="meta">${esc(meta.target)} · ${esc(meta.when)} · Node ${esc(meta.node)} · ${esc(meta.commit)}</p>
<p class="verdict ${summary.ok ? 'ok' : 'no'}">${summary.ok ? 'Nothing failed.' : `${summary.failed} check${summary.failed === 1 ? '' : 's'} failed.`}${summary.waiting ? ` ${summary.waiting} waiting on something outside the code.` : ''}${summary.notRun ? ` ${summary.notRun} not run here.` : ''}</p>
<p class="sum"><b>${summary.passed} passed</b><b>${summary.failed} failed</b><b>${summary.waiting} waiting</b><b>${summary.notRun} not run</b></p>
${rows}
</main></html>`)
  return summary
}
