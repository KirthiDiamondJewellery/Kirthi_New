/**
 * The first half of "pnpm build:deploy", which the host runs for every deployment (vercel.json says so): it makes sure that
 * the settings are there and that this is the right database and the right file stores, and then brings the tables up to
 * date. Nothing is changed when it refuses. Each change of the tables is a step of its own: when a later one fails, the
 * earlier ones stay. The site that is running stays in every case.
 */
import 'dotenv/config'
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import pg from 'pg'
import { notReached, notReady, worthKnowing } from '../src/lib/deployment'
import { markAsLive, refusal, shutSecondDoor, whose } from '../src/lib/liveDatabase'
import { lookAtLock, lookAtStore } from '../src/lib/liveStore'

const stop = (why: string): never => { console.error(why); process.exit(1) }
const gaps = notReady(process.env, { running: process.versions.node, pinned: readFileSync('.nvmrc', 'utf8') })
if (gaps.length) stop(`This deployment is not ready:\n${gaps.map((g) => `- ${g}`).join('\n')}`)
for (const line of worthKnowing(process.env)) console.warn(`Note: ${line}`)
const connectionString = process.env.DATABASE_URL!
const stage = process.env.VERCEL_ENV

async function ask<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString, connectionTimeoutMillis: 15_000 })
  try { await c.connect(); return await fn(c) } finally { await c.end().catch(() => {}) }
}

async function main() {
  const { empty, owner } = await ask(whose).catch((e: Error) => stop(notReached(e)))
  const why = refusal({ stage, owner, empty, isNew: process.env.NEW_DATABASE === 'yes' })
  if (why) stop(why)
  const token = process.env.BLOB_READ_WRITE_TOKEN, store = token ? await lookAtStore(stage, token) : {}
  if (store.refused) stop(store.refused)
  if (store.note) console.warn(`Note: ${store.note}`)
  const papers = process.env.PAPERS_READ_WRITE_TOKEN, open = papers && (await lookAtLock(stage, papers))
  if (open) stop(open)
  // Before the tables are made, so that no new one is open even for a moment.
  await ask(shutSecondDoor).catch((e: Error) => console.warn(`Note: The tables could not be closed to the Data API of the database (${e.message}). See that it is switched off: docs/runbook.md, Before the first deployment.`))
  const migrated = spawnSync('pnpm', ['payload', 'migrate'], { stdio: 'inherit' })
  if (migrated.status !== 0) stop('The tables could not be brought up to date. The site that is running now stays as it is.')
  // For the page that is shown when the database is gone: the build writes these numbers into it.
  const { rows } = await ask((c) => c.query(`SELECT locality AS place, phone FROM boutiques WHERE _status = 'published' AND phone <> '' ORDER BY sort_order, created_at LIMIT 5`))
  writeFileSync('.house-numbers.json', JSON.stringify(rows))
  if (stage !== 'production') return
  await ask(markAsLive)
  if (!rows.length) console.warn('Note: No boutique with a telephone number is published yet, so the page for a fault can name none. Deploy once more when they are.')
}
void main()
