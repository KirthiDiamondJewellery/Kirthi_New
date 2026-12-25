/**
 * COPY_DATABASE_URL=postgres://… pnpm clean:copy
 * Takes every person out of a copy of the live database, so that a preview may use it. The address has a setting of its
 * own, so that nobody cleans the database of their site by mistake, and the live one is refused in any case.
 */
import 'dotenv/config'
import pg from 'pg'
import { cleanCopy } from '../src/lib/cleanCopy'
import { notReached } from '../src/lib/deployment'
import config from '../src/payload.config'

async function main() {
  const connectionString = process.env.COPY_DATABASE_URL
  if (!connectionString) throw new Error('Say which database: COPY_DATABASE_URL=postgres://… pnpm clean:copy')
  const db = new pg.Client({ connectionString, connectionTimeoutMillis: 15_000 })
  try {
    await db.connect().catch((e: Error) => { throw new Error(notReached(e)) })
    const done = await cleanCopy(db, await config)
    if ('refused' in done) throw new Error(`${done.refused} Nothing was changed.`)
    console.log(`Taken out of the copy:\n${(done.taken.length ? done.taken : ['nothing: it held nobody']).map((t) => `- ${t}`).join('\n')}\nA preview may use it now. Nobody can sign in there yet: “pnpm owner:link” makes the first account.`)
  } finally { await db.end().catch(() => {}) }
}
main().catch((e: Error) => { console.error(e.message); process.exitCode = 1 })
