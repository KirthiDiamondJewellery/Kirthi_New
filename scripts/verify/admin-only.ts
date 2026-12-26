/** Runs only the checks of the admin against an app that is already running. For working on the admin: `tsx scripts/verify/admin-only.ts http://localhost:3100 email password`. */
import { adminJourneys } from './admin'
import { results } from './lib'

const [base, email, password] = process.argv.slice(2)
adminJourneys(base, { email, password }, 'verify-report/screens').then(() => { for (const { id, notes } of results) for (const n of notes) console.log(`  ${id}: ${n}`); process.exit(results.some((r) => r.status === 'fail') ? 1 : 0) })
