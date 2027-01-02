/**
 * A copy of the site to look at: with a database of its own, a stand-in for the file store and somebody to sign in as.
 * Nothing in it reaches the real site or leaves this computer, and all of it is gone when it is stopped.
 *
 *   pnpm try                    built as the host builds it, which takes a minute or two
 *   pnpm try --dev              for work on the code: every change is seen at once
 *   pnpm try --texts <folder>   with the prepared texts of that folder loaded as drafts
 *   pnpm try --port 3500        at another address than http://localhost:3400
 *
 * It needs Postgres on this computer, as "pnpm verify" does.
 */
import 'dotenv/config'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import pg from 'pg'
import { isLocalDatabase } from '../src/lib/liveDatabase'
import { storageStandIn } from '../tests/storageStandIn'
import { runBeside, startServer, tail, until } from './verify/lib'
import { MARKERS } from './verify/onlyHere'

const given = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined }
const dev = process.argv.includes('--dev'), texts = given('--texts'), port = Number(given('--port') ?? 3400), site = `http://localhost:${port}`
const postgres = process.env.VERIFY_ADMIN_DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:5432/postgres'
const name = `kirthi_try_${Date.now()}`, files = path.join(os.tmpdir(), name)
const who = { email: 'owner@try.invalid', password: `try-${randomBytes(6).toString('hex')}` }

async function sql(statement: string) {
  const db = new pg.Client({ connectionString: postgres })
  await db.connect()
  try { await db.query(statement) } finally { await db.end() }
}

/** The site while somebody works on it. What it says goes into a file, as with the other one. */
async function working(env: Record<string, string>) {
  const file = path.join(os.tmpdir(), `${name}.log`), out = fs.openSync(file, 'w')
  const child = spawn('pnpm', ['exec', 'next', 'dev', '-p', String(port)], { env: { ...process.env, ...env, NODE_ENV: 'development' }, stdio: ['ignore', out, out], detached: true })
  const log = () => fs.readFileSync(file, 'utf8')
  const stop = () => { try { process.kill(-child.pid!, 'SIGTERM') } catch { /* it has stopped by itself */ } fs.rmSync(file, { force: true }) }
  if (!(await until(() => fetch(`${site}/robots.txt`).then((r) => r.ok, () => false), 180_000, 1000))) { const said = tail(log(), 40); stop(); throw new Error(`The site did not start.\n${said}`) }
  return { log, stop }
}

async function main() {
  if (!isLocalDatabase(postgres)) throw new Error('VERIFY_ADMIN_DATABASE_URL is on another computer. This copy is made only on your own.')
  if (await fetch(site).then(() => true, () => false)) throw new Error(`Something answers at ${site} already. Stop it, or choose another number with --port.`)
  const store = await storageStandIn(port + 1)
  let running: { stop: () => void } | null = null
  const away = async () => { running?.stop(); await store.close(); fs.rmSync(files, { recursive: true, force: true }); await sql(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`) }
  const stopped = new Promise<void>((done) => { for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => done()) })
  try {
    await sql(`CREATE DATABASE ${name}`)
    // Whatever the settings of this computer say: no real storage, no real mail, no real payment, and nobody is told of a page that is only tried.
    const env = { DATABASE_URL: postgres.replace(/\/[^/]*$/, `/${name}`), PAYLOAD_SECRET: `try-${name}-${randomBytes(12).toString('hex')}`, NEXT_PUBLIC_SITE_URL: site, INTERNAL_ORIGIN: site, NODE_ENV: 'production', CRON_SECRET: MARKERS.CRON_SECRET,
      SMTP_HOST: '', SMTP_PASS: '', INDEXNOW_KEY: '', RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '', RAZORPAY_WEBHOOK_SECRET: '', FILES_DIR: files, ...store.env }
    // While somebody works on the code the tables follow it, so this makes them, and the owner's link with them.
    const link = await runBeside('pnpm', ['-s', 'owner:link', who.email], { ...env, NODE_ENV: 'development' }), token = link.out.match(/\/admin\/reset\/([0-9a-f]{40})/)?.[1]
    if (!token) throw new Error(`The tables could not be made.\n${tail(link.out, 40)}`)
    if (texts) { const load = await runBeside('pnpm', ['-s', 'load:texts', path.resolve(texts), 'write'], env); console.log(tail(load.out, 12)); if (!load.ok) throw new Error('The texts could not be loaded.') }
    if (dev) running = await working(env)
    else {
      console.log('Building. This takes a minute or two.')
      const built = await runBeside('pnpm', ['run', 'build'], env)
      if (!built.ok) throw new Error(tail(built.out, 40))
      running = await startServer(port, env)
    }
    const set = await fetch(`${site}/api/users/reset-password`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, password: who.password }) })
    if (!set.ok) throw new Error(`Nobody can sign in: ${await set.text()}`)
    console.log(`\nThe site    ${site}\nThe admin   ${site}/admin\nSign in as  ${who.email}\nPassword    ${who.password}\n\nCtrl and C stop it. Its database and its files go with it.`)
    await stopped
  } finally { await away() }
}
main().then(() => process.exit(0), (e: Error) => { console.error(e.message); process.exit(1) })
