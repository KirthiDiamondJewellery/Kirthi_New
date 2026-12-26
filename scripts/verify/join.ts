import fs from 'node:fs'
import path from 'node:path'
import type { Result } from './lib'
import { PARTS } from './parts'
import { writeReport } from './report'

type Report = { summary: { finished: boolean } & Record<string, unknown>; results: Result[] }

/**
 * One list out of the parts of a run. Each part names every check, so one that nobody has run is seen. A check that ran in
 * several of them, as the build does, has failed if it failed in one. A part that left nothing, or stopped on the way, has
 * failed by name: what it was to look at, nobody has seen.
 */
export function joined(parts: Record<string, Report | null>): Result[] {
  const told = Object.values(parts).flatMap((r) => (r ? [r.results] : [])).sort((a, b) => b.length - a.length).flat().filter((r) => r.id !== 'engine')
  const list = [...new Set(told.map((r) => r.id))].map((id): Result => {
    const same = told.filter((r) => r.id === id), ran = same.filter((r) => r.status !== 'skipped')
    return ran.find((r) => r.status === 'fail') ?? ran[0] ?? same.find((r) => !r.apart) ?? { id, title: same[0].title, status: 'skipped', ms: 0, notes: [], reason: 'No part of this run has done it.' }
  })
  const broken = (name: string, why: string): Result => ({ id: 'engine', title: `The part “${name}”`, status: 'fail', ms: 0, notes: ['FAIL: ' + why] })
  return [...list, ...Object.entries(parts).flatMap(([name, r]) => [
    ...(r ? r.results.filter((x) => x.id === 'engine').map((x) => ({ ...x, title: `${x.title}, in the part “${name}”` })) : [broken(name, 'It has left no report.')]),
    ...(r && !r.summary.finished ? [broken(name, 'It stopped before its end.')] : []),
  ])]
}

// tsx scripts/verify/join.ts <folder>: the last job of .github/workflows/verify.yml, with the reports of all parts in that folder.
if (process.argv[1]?.endsWith('join.ts')) {
  const into = 'verify-report', parts = Object.fromEntries(Object.keys(PARTS).map((name): [string, Report | null] => {
    const from = path.join(process.argv[2], `${into}-${name}`), file = path.join(from, 'report.json')
    // The pictures a part has kept, and what the tests said, lie beside its report and go along.
    if (fs.existsSync(from)) fs.cpSync(from, into, { recursive: true })
    return [name, fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null]
  }))
  const said = (what: string) => String(Object.values(parts).find(Boolean)?.summary[what] ?? 'unknown')
  const summary = writeReport(into, { target: `Local builds on throwaway databases, in ${Object.keys(parts).length} parts`, when: said('when'), node: said('node'), commit: said('commit') }, joined(parts), true)
  console.log(`${summary.passed} passed, ${summary.failed} failed, ${summary.waiting} waiting, ${summary.notRun} not run. Report: ${into}/index.html`)
  process.exit(summary.ok && !summary.leftOut ? 0 : 1)
}
