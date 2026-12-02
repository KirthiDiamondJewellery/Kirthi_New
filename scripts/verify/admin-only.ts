/** Runs only the admin journeys against an app that is already running. For working on the admin: `tsx scripts/verify/admin-only.ts http://localhost:3100 email password`. */
import { adminJourneys } from './admin'
import { results } from './lib'

const [base, email, password] = process.argv.slice(2)
adminJourneys(base, { email, password }, 'verify-report/screens').then(() => { for (const n of results[0].notes) console.log('  ' + n); process.exit(results[0].status === 'fail' ? 1 : 0) })
