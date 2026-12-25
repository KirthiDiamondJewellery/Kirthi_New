/**
 * The first half of "pnpm build:deploy", which the host runs for every deployment (vercel.json says so): it makes sure that
 * the settings are there and that this is the right database, and then brings its tables up to date. Nothing is changed
 * when it stops, and the site that is running stays.
 */
import 'dotenv/config'
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import pg from 'pg'
import { notReady, worthKnowing } from '../src/lib/deployment'
import { refusal } from '../src/lib/liveDatabase'

const MARK = 'live'
const stop = (why: string): never => { console.error(why); process.exit(1) }
const gaps = notReady(process.env, { running: process.versions.node, pinned: readFileSync('.nvmrc', 'utf8') })
if (gaps.length) stop(`This deployment is not ready:\n${gaps.map((g) => `- ${g}`).join('\n')}`)
for (const line of worthKnowing(process.env)) console.warn(`Note: ${line}`)
const connectionString = process.env.DATABASE_URL!
const stage = process.env.VERCEL_ENV

async function ask<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString })
  try { await c.connect(); return await fn(c) } finally { await c.end().catch(() => {}) }
}

async function main() {
  const { live, empty } = await ask(async (c) => {
    const { rows: [r] } = await c.query(`SELECT to_regclass('payload_migrations') IS NULL AS empty, obj_description(to_regclass('payload_migrations')) AS mark`)
    return { empty: r.empty as boolean, live: r.mark === MARK }
  }).catch((e: Error) => stop(`The database cannot be reached: ${e.message}`))

  const why = refusal({ stage, live, empty, isNew: process.env.NEW_DATABASE === 'yes' })
  if (why) stop(why)
  const migrated = spawnSync('pnpm', ['payload', 'migrate'], { stdio: 'inherit' })
  if (migrated.status !== 0) stop('The tables could not be brought up to date. The site that is running now stays as it is.')
  // For the page that is shown when the database is gone: the build writes these numbers into it.
  const { rows } = await ask((c) => c.query(`SELECT locality AS place, phone FROM boutiques WHERE _status = 'published' AND phone <> '' ORDER BY name LIMIT 5`))
  writeFileSync('.house-numbers.json', JSON.stringify(rows))
  if (stage === 'production') await ask((c) => c.query(`COMMENT ON TABLE payload_migrations IS '${MARK}'`))
}
void main()
