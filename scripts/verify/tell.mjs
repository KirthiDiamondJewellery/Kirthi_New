/**
 * Tells the live site what the check has found, so that it stands on the first page of the admin and reaches the house by
 * mail (src/lib/lastCheck.ts). Run by .github/workflows/live.yml after the check, whether it passed or not. The site knows
 * the caller by CRON_SECRET.
 */
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'

/** The report as the site keeps it: how many of each, and for every check that failed the first thing it says. */
export function result(report, target, reportUrl) {
  if (!report) return { target, reportUrl, passed: 0, failed: 0, waiting: 0, finished: false, faults: [] }
  const { summary, results } = report
  const faults = results.filter((r) => r.status === 'fail').map((r) => {
    const said = r.notes.filter((n) => n.startsWith('FAIL: ')).map((n) => n.slice(6))
    return { id: r.id, title: r.title, found: `${(said[0] ?? '').slice(0, 300)}${said.length > 1 ? ` (and ${said.length - 1} more)` : ''}` }
  })
  return { target, reportUrl, passed: summary.passed, failed: summary.failed, waiting: summary.waiting, finished: summary.finished === true, faults }
}

async function tell() {
  const site = (process.env.SITE ?? '').trim().replace(/\/+$/, ''), secret = process.env.CRON_SECRET ?? '', file = process.argv[2] ?? 'verify-report/report.json'
  if (!/^https:\/\/[^/]+$/.test(site) || !secret) {
    console.log('::error title=live site::The result reaches nobody: in the settings of the repository the variable LIVE_URL (https://… and nothing behind it) or the secret CRON_SECRET is missing.')
    return 1
  }
  let report = null
  try { report = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { console.log(`There is no report in ${file}. The site is told that the check stopped.`) }
  const body = JSON.stringify(result(report, site, process.env.REPORT_URL ?? ''))
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(`${site}/api/last-check`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${secret}` }, body, signal: AbortSignal.timeout(30_000) })
      const said = (await r.text()).slice(0, 300)
      if (r.ok) { console.log(`The site has kept the result: ${said}`); return 0 }
      console.log(`The site answered ${r.status}: ${said}`)
      if (r.status === 401) { console.log('CRON_SECRET in the settings of the repository is not the one the site has at the host.'); break }
    } catch (e) { console.log(`The site does not answer: ${e.message}`) }
    if (i < 3) await new Promise((go) => setTimeout(go, i * 10_000))
  }
  console.log('::error title=live site::The site could not be told what the check found.')
  return 1
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await tell()
