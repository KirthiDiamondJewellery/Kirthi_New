import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { pool } from '@/lib/database'
import { markAsLive, shutSecondDoor, whose } from '@/lib/liveDatabase'
import { filled } from '../workbook'

/** The live site marks its database. Whoever comes to it from elsewhere is stopped, however they open it. */
const url = process.env.DATABASE_URL!, copyUrl = url.replace(/[^/]+$/, (name) => `${name}_copy`)
const on = async <T>(address: string, work: (c: pg.Client) => Promise<T>) => { const c = new pg.Client(address); await c.connect(); try { return await work(c) } finally { await c.end() } }
const server = (question: string) => on(url.replace(/[^/]+$/, 'postgres'), (c) => c.query(question))
/** Any program that opens the database with the settings of the site: "pnpm dev", a script, somebody's own. */
const open = async (address = url) => {
  const was = process.env.DATABASE_URL
  process.env.DATABASE_URL = address
  const p = new pg.Pool(pool() as pg.PoolConfig)
  try { return await p.query('SELECT 1').then(() => 'open', (e: Error) => e.message) } finally { await p.end(); process.env.DATABASE_URL = was }
}
/** A command as somebody types it at home. The tables of a database on another machine are never compared there, so they are not here. */
const run = (...command: string[]) => {
  const r = spawnSync('pnpm', ['-s', ...command], { encoding: 'utf8', env: { ...process.env, VERCEL_ENV: '', NODE_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://house.test' } })
  return { ok: r.status === 0, said: r.stdout + r.stderr }
}
const copy = url.split('/').pop() + '_copy', isOpen = (address: string) => on(address, async (c) => (await c.query('SELECT "on" FROM selling')).rows[0].on)

beforeAll(async () => {
  const payload = await (await import('payload')).getPayload({ config: (await import('@/payload.config')).default })
  await payload.create({ collection: 'users', data: { email: 'owner@test.invalid', password: 'a long enough pass phrase', role: 'owner' } })
  // Online buying was tried here, and there it opens whatever is missing.
  for (const name of ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']) vi.stubEnv(name, 'rzp_test_made_up')
  await payload.updateGlobal({ slug: 'selling', data: { on: true } })
  vi.unstubAllEnvs()
  await on(url, markAsLive)
  // A database is copied only while nobody is in it.
  await payload.db.pool.end()
  await server(`DROP DATABASE IF EXISTS ${copy}`)
  await server(`CREATE DATABASE ${copy} TEMPLATE ${url.split('/').pop()}`)
}, 120_000)
afterAll(async () => { vi.unstubAllEnvs(); await server(`DROP DATABASE IF EXISTS ${copy}`) })

describe('the live database', () => {
  it('keeps nothing of a trial that would open online buying before the owner says so there', async () => { expect(await isOpen(url)).toBe(false) })
  it('is opened by nobody else, neither for its tables nor for what is in them', async () => {
    expect(await open()).toMatch(/^This is the live database, and this is not the live site\./)
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(await open()).toMatch(/^This is the live database/)
    vi.unstubAllEnvs()
    const tables = run('payload', 'migrate')
    expect(tables.ok).toBe(false)
    expect(tables.said).toContain('This is the live database, and this is not the live site.')
  })
  it('is open to the live site, and to the four commands that are made for it', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    expect(await open()).toBe('open')
    vi.unstubAllEnvs()
    const link = run('owner:link', 'owner@test.invalid')
    expect(link.said).toMatch(/The account is known\. .*\nhttps:\/\/house\.test\/admin\/reset\/[0-9a-f]{40}/)
    expect(run('load:addresses').said).toMatch(/\d+ old addresses added/)
    const texts = fs.mkdtempSync(path.join(os.tmpdir(), 'texts-'))
    fs.mkdirSync(path.join(texts, 'policies'))
    fs.writeFileSync(path.join(texts, 'policies', 'privacy.json'), JSON.stringify({ slug: 'privacy', title: 'Privacy', summary: 'What the house keeps.', body: 'The house keeps your name.' }))
    expect(run('load:texts', texts).said).toMatch(/1 to make, .*Nothing was written/s)
    const pieces = fs.mkdtempSync(path.join(os.tmpdir(), 'pieces-'))
    fs.writeFileSync(path.join(pieces, 'pieces.xlsx'), filled({ Pieces: [{ 'Reference number': 'KD-1', Name: 'Invented ring' }] }))
    expect(run('load:pieces', pieces).said).toMatch(/1 piece to make, .*Nothing was written/s)
  }, 120_000)
  it('is told apart from a copy, which is opened by nobody while customers are in it', async () => {
    expect(await on(url, whose)).toEqual({ empty: false, owner: 'live' })
    expect(await on(copyUrl, whose)).toEqual({ empty: false, owner: 'copy' })
    expect(await open(copyUrl)).toMatch(/still holds customers/)
  })
  it('may move: a backup that takes its place, or a new server, is the live one as soon as the live site has been there', async () => {
    await on(copyUrl, (c) => c.query('UPDATE selling SET "on" = true'))
    await on(copyUrl, markAsLive)
    expect([await on(copyUrl, whose), await isOpen(copyUrl)]).toEqual([{ empty: false, owner: 'live' }, true])
    // The mark from before the name of the database stood in it.
    await on(copyUrl, (c) => c.query(`COMMENT ON TABLE payload_migrations IS 'live'`))
    expect(await on(copyUrl, whose)).toEqual({ empty: false, owner: 'live' })
  })
  it('is told apart from a copy on a server with the same number: a host may make all its servers from one picture, and there the database has the same number too', async () => {
    await on(copyUrl, markAsLive)
    // What pg_restore does with a table: it makes a new one and writes the old remark on it.
    await on(copyUrl, (c) => c.query(`DO $$ DECLARE mark text := obj_description('payload_migrations'::regclass); BEGIN
      ALTER TABLE payload_migrations RENAME TO away; CREATE TABLE payload_migrations (LIKE away INCLUDING ALL); EXECUTE format('COMMENT ON TABLE payload_migrations IS %L', mark); END $$`))
    expect(await on(copyUrl, whose)).toEqual({ empty: false, owner: 'copy' })
    expect(await open(copyUrl)).toMatch(/still holds customers/)
  })
})

describe('the second door of a database at Supabase', () => {
  // A role as Supabase makes them: every new table is open to it by itself.
  const stranger = `${copy}_stranger`
  const reads = (table: string) => on(copyUrl, async (c) => { await c.query(`SET ROLE ${stranger}`); return c.query(`SELECT * FROM ${table}`).then((r) => `${r.rowCount} read`, (e: Error) => e.message) })
  beforeAll(() => on(copyUrl, (c) => c.query(`CREATE ROLE ${stranger}; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO ${stranger}; GRANT ALL ON ALL TABLES IN SCHEMA public TO ${stranger}`)))
  afterAll(() => on(copyUrl, (c) => c.query(`DROP OWNED BY ${stranger}; DROP ROLE ${stranger}`)))

  it('is shut for the tables that are there and for those that come later, and the site itself goes on reading', async () => {
    expect(await reads('users')).toBe('1 read')
    // Something in the same place that belongs to somebody else must not stop it.
    await on(copyUrl, (c) => c.query('CREATE TABLE of_another (id int); ALTER TABLE of_another OWNER TO pg_monitor'))
    await on(copyUrl, (c) => shutSecondDoor(c, [stranger, 'nobody_of_this_name']))
    await on(copyUrl, (c) => c.query('CREATE TABLE a_later_one (id int)'))
    expect(await reads('users')).toBe('permission denied for table users')
    expect(await reads('a_later_one')).toBe('permission denied for table a_later_one')
    expect((await on(copyUrl, (c) => c.query('SELECT email FROM users'))).rowCount).toBe(1)
  })
  it('is left alone where nobody of these names is known', async () => {
    const asked: string[] = []
    await shutSecondDoor({ query: async (sql) => { asked.push(sql); return { rows: [{ who: null }] } } })
    expect(asked).toHaveLength(1)
    expect(asked[0]).toContain(`'anon','authenticated','service_role'`)
  })
})
