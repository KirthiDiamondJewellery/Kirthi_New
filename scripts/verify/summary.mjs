/**
 * Writes the result of a verify run where GitHub shows it: a table in the run's summary, and one annotation for each
 * failure. Run by .github/workflows/verify.yml after the checks, whether they passed or not.
 */
import fs from 'node:fs'

const file = process.argv[2] ?? 'verify-report/report.json'
const out = process.env.GITHUB_STEP_SUMMARY
const write = (text) => { if (out) fs.appendFileSync(out, text + '\n'); else console.log(text) }

if (!fs.existsSync(file)) {
  write('**The checks stopped before a report was written.** See the log of the step "pnpm verify".')
  console.log('::error title=verify::No report was written')
  process.exit(0)
}

const { summary, results } = JSON.parse(fs.readFileSync(file, 'utf8'))
const word = { pass: 'Passed', fail: 'Failed', waiting: 'Waiting', skipped: 'Not run' }
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, '<br>')
const failures = (r) => r.notes.filter((n) => n.startsWith('FAIL: ')).map((n) => n.slice(6))

if (summary.finished === false) {
  write('**The run stopped before the end.** The table shows how far it came; the step "pnpm verify" shows why.\n')
  console.log('::error title=verify::The run stopped before the end')
}
write(`**${summary.passed} passed, ${summary.failed} failed, ${summary.waiting} waiting, ${summary.notRun} not run.** Commit ${summary.commit}, Node ${summary.node}.\n`)
write('| | Check | Time | What was found |\n|---|---|---|---|')
for (const r of results) {
  const found = r.status === 'fail' ? failures(r).slice(0, 12).map((f) => f.slice(0, 500)).join('\n') : r.reason ?? ''
  write(`| ${word[r.status]} | ${cell(r.title)} | ${(r.ms / 1000).toFixed(0)} s | ${cell(found)} |`)
}
// An annotation holds one line: line breaks and percent signs have to be written in GitHub's own way.
const line = (s) => s.slice(0, 900).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')
for (const r of results.filter((r) => r.status === 'fail')) console.log(`::error title=${r.id}::${line(failures(r).slice(0, 6).join('\n'))}`)
