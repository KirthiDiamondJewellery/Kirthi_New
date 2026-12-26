/**
 * verify: one command that runs all the checks and writes verify-report/index.html and report.json.
 * Not covered: many files uploaded at once, an article with pictures in its text built through the screens, and publishing at a set time.
 *
 *   pnpm verify                      build on a throwaway database, start the app, check it, clean up
 *   pnpm verify --url https://…      check a deployed candidate or production (no build, no test data)
 *   pnpm verify --skip performance   leave a named check out (it is reported as not run)
 *   pnpm verify --only a11y          run the named checks alone, and what they stand on
 */
import 'dotenv/config'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import pg from 'pg'
import { addressChecks } from './addresses'
import { adminJourneys } from './admin'
import { healthCheck } from './health'
import { check, NEEDED, plan, results, run, runBeside, startServer, tail } from './lib'
import { plantedFaults } from './planted'
import { outageCheck } from './outage'
import { writeReport } from './report'
import { silenceCheck } from './silence'
import { siteChecks } from './site'
import { STORE_MARK } from '../../src/lib/liveStore'
import { storageStandIn } from '../../tests/storageStandIn'
import { storyChecks, templateChecks } from './templates'

const args = process.argv.slice(2)
const flag = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined }
const remote = flag('--url')?.replace(/\/$/, '')
const named = (name: string) => args.flatMap((a, i) => (a === name ? (args[i + 1] ?? '').split(',') : []))
plan.skip = new Set(named('--skip'))
if (args.includes('--only')) plan.only = new Set(named('--only'))
for (const id of NEEDED) if (plan.skip.has(id)) { console.error(`“${id}” cannot be left out: the other checks stand on it.`); process.exit(2) }
const started = new Date()
const PORT = 3210
const adminDb = process.env.VERIFY_ADMIN_DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:5432/postgres'
const dbName = `kirthi_verify_${Date.now()}`
const dbUrl = adminDb.replace(/\/[^/]*$/, '/' + dbName), copyName = dbName + '_copy'
const local = `http://localhost:${PORT}`
const env = { DATABASE_URL: dbUrl, TEST_DATABASE_URL: dbUrl, PAYLOAD_SECRET: 'verify-' + dbName, NEXT_PUBLIC_SITE_URL: local, INTERNAL_ORIGIN: local, NODE_ENV: 'production',
  // Whatever this machine has: a check never writes to the real storage, sends a real mail or tells Bing of a test page.
  // The site that is looked at in the browser gets a stand-in for the storage, see "store".
  BLOB_READ_WRITE_TOKEN: '', SMTP_HOST: '', SMTP_PASS: '', INDEXNOW_KEY: '', CRON_SECRET: '',
  // The pictures made for the run lie in a folder of their own, and go with it.
  FILES_DIR: path.join(os.tmpdir(), dbName) }
/** The build gets a value for every secret, as on the host, so that one that reaches a browser can be found. The server runs without mail. */
const secrets = { PAYLOAD_SECRET: env.PAYLOAD_SECRET, DATABASE_URL: dbUrl, BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_verifymarker_0123456789abcdef', SMTP_PASS: 'verify-marker-of-the-mail-password', CRON_SECRET: 'verify-marker-of-the-timed-calls' }
const admin = { email: 'verify@test.invalid', password: 'verify-' + Math.random().toString(36).slice(2) + 'A1' }

async function ask(connectionString: string, statement: string) {
  const c = new pg.Client({ connectionString })
  await c.connect()
  try { return (await c.query(statement)).rows } finally { await c.end() }
}
const sql = async (statement: string) => { await ask(adminDb, statement) }

let server: Awaited<ReturnType<typeof startServer>> | null = null
/** Stands in for the host's storage, so that photographs, films and papers go the way they will go on the host. */
let store: Awaited<ReturnType<typeof storageStandIn>> | null = null
const cleanUp = async () => { server?.stop(); await store?.close(); fs.rmSync(env.FILES_DIR, { recursive: true, force: true }); if (!remote) for (const name of [copyName, dbName]) await sql(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`).catch(() => {}) }
// Stopped by hand or by GitHub's own limit: nothing is left running, and the report keeps what was found.
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void cleanUp().then(() => process.exit(130)) })

let commit = 'no commit'
try { commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim() + (execSync('git status --porcelain', { encoding: 'utf8' }).trim() ? ' (with uncommitted changes)' : '') } catch { /* not a repository */ }
const report = (finished: boolean) => writeReport('verify-report', { target: remote ?? 'Local build on a throwaway database', when: started.toISOString().replace('T', ' ').slice(0, 16) + ' UTC', node: process.versions.node, commit }, results, finished)
plan.after = () => { report(false) }

async function main() {
  try {
    if (!remote) {
      await check('node', 'Node version matches the pinned version', ({ fail, note }) => {
        const want = fs.readFileSync('.nvmrc', 'utf8').trim()
        const engines = JSON.parse(fs.readFileSync('package.json', 'utf8')).engines.node
        if (process.versions.node !== want) fail(`Running Node ${process.versions.node}, pinned ${want}`)
        if (engines !== want) fail(`package.json engines says ${engines}, .nvmrc says ${want}`)
        const ci = fs.existsSync('.github/workflows/verify.yml') ? fs.readFileSync('.github/workflows/verify.yml', 'utf8') : ''
        if (!ci.includes('node-version-file: .nvmrc')) fail('CI does not read the Node version from .nvmrc')
        note(`Node ${process.versions.node}; .nvmrc, package.json and CI agree.`)
      })
      await check('types', 'TypeScript, strict', ({ fail }) => { const r = run('pnpm', ['run', 'typecheck']); if (!r.ok) fail(tail(r.out)) })
      await check('lint', 'Lint', ({ fail }) => { const r = run('pnpm', ['run', 'lint']); if (!r.ok) fail(tail(r.out)) })

      await sql(`CREATE DATABASE ${dbName}`)
      await check('tests', 'Unit and integration tests, on a throwaway database', ({ fail, note }) => {
        const r = run('pnpm', ['exec', 'vitest', 'run', '--config', './vitest.config.mts'], { ...env, NODE_ENV: 'test' })
        const line = r.out.split('\n').find((l) => /Tests\s/.test(l))?.replace(/\u001b\[[0-9;]*m/g, '').trim()
        if (!r.ok) fail(tail(r.out, 40)); else note(line ?? 'passed')
      })
      // The tests leave users and media behind; the site checks start from a clean, migrated database.
      await sql(`DROP DATABASE ${dbName} WITH (FORCE)`)
      await sql(`CREATE DATABASE ${dbName}`)
      await check('schema', 'The migrations make exactly the tables the site asks for, with and without picture storage', ({ fail, note }) => {
        const dir = 'src/migrations', before = new Set(fs.readdirSync(dir)), index = fs.readFileSync(`${dir}/index.ts`)
        for (const token of ['', 'vercel_blob_rw_verify_abcdef']) {
          const m = run('pnpm', ['payload', 'migrate:create', 'verify_schema', '--skip-empty'], { ...env, BLOB_READ_WRITE_TOKEN: token })
          if (!m.ok) fail(tail(m.out))
          // Whatever this wrote is only an answer to the question, so it is read and taken away again.
          for (const f of fs.readdirSync(dir).filter((f) => !before.has(f) && f.includes('verify_schema'))) {
            if (f.endsWith('.ts')) fail(`A migration is missing${token ? ' for picture storage' : ''}: ${(fs.readFileSync(`${dir}/${f}`, 'utf8').match(/(CREATE|ALTER|DROP)[^;]*;/g) ?? []).slice(0, 4).join(' ')}`)
            fs.rmSync(`${dir}/${f}`)
          }
          fs.writeFileSync(`${dir}/index.ts`, index)
        }
        note('Asked twice: once with the pictures in a folder, once with them in storage.')
      })
      const built = await check('build', 'Database migration and production build', async ({ fail, note }) => {
        // The live site leaves a mark in its storage too, so the stand-in is there before the first deployment.
        store = await storageStandIn(PORT + 1)
        Object.assign(env, store.env, { BLOB_READ_WRITE_TOKEN: secrets.BLOB_READ_WRITE_TOKEN })
        // The same steps as on the host, and first the mistakes that must stop before anything is changed.
        const settings = { ...env, ...secrets, NEXT_PUBLIC_SITE_URL: 'https://house.test' }
        const deploy = (stage: string, more: Record<string, string> = {}) => runBeside('pnpm', ['exec', 'tsx', 'scripts/deploy-database.ts'], { ...settings, VERCEL_ENV: stage, NEW_DATABASE: '', ...more })
        const bare = await deploy('production', { NEXT_PUBLIC_SITE_URL: '', CRON_SECRET: '', BLOB_READ_WRITE_TOKEN: '' })
        if (bare.ok || !['NEXT_PUBLIC_SITE_URL', 'CRON_SECRET', 'BLOB_READ_WRITE_TOKEN'].every((n) => bare.out.includes(n))) fail('A deployment without the settings it needs does not stop and name them: ' + tail(bare.out, 6))
        if ((await deploy('production')).ok) fail('The live site would start over in an empty database without asking')
        const m = await deploy('production', { NEW_DATABASE: 'yes' }); if (!m.ok) return fail(tail(m.out))
        const again = await deploy('production'); if (!again.ok) fail('The next deployment of the live site is refused: ' + tail(again.out, 5))
        if ((await deploy('preview')).ok) fail('A preview may change the live database')
        const laptop = run('pnpm', ['payload', 'migrate'], env)
        if (laptop.ok || !laptop.out.includes('This is the live database')) fail('A laptop with the live address may change the live tables: ' + tail(laptop.out, 6))
        // A copy of it for a preview: refused while it holds anybody, cleaned by one command, and never with the storage of the live site.
        const at = { DATABASE_URL: dbUrl.replace(dbName, copyName), BLOB_READ_WRITE_TOKEN: '' }
        await sql(`CREATE DATABASE ${copyName} TEMPLATE ${dbName}`)
        if ((await deploy('preview', at)).ok) fail('A preview may use a copy of the live database that has not been cleaned')
        const clean = run('pnpm', ['-s', 'clean:copy'], { ...settings, COPY_DATABASE_URL: at.DATABASE_URL }); if (!clean.ok) fail('A copy cannot be cleaned: ' + tail(clean.out, 6))
        const trial = await deploy('preview', at); if (!trial.ok) fail('A preview with a clean copy is refused: ' + tail(trial.out, 6))
        const shared = await deploy('preview', { DATABASE_URL: at.DATABASE_URL }); if (shared.ok || !shared.out.includes('This is the file store of the live site')) fail('A preview may use the storage of the live site: ' + tail(shared.out, 6))
        await sql(`DROP DATABASE ${copyName} WITH (FORCE)`)
        // Tables that cannot be made: the last step is asked for a second time, and finds its own tables in the way.
        const shape = async () => (await ask(dbUrl, `SELECT md5(string_agg(table_name || '.' || column_name || ' ' || data_type, ',' ORDER BY table_name, column_name)) AS shape FROM information_schema.columns WHERE table_schema = 'public'`))[0].shape
        const before = await shape(), last = '(SELECT max(id) FROM payload_migrations)'
        await ask(dbUrl, `UPDATE payload_migrations SET name = name || ' (put aside)' WHERE id = ${last}`)
        const broken = await deploy('production')
        if (broken.ok || !/already exists[^]*stays as it is/.test(broken.out)) fail('A deployment whose tables cannot be made goes on, or does not say why it stopped: ' + tail(broken.out, 6))
        if ((await shape()) !== before) fail('A deployment that failed has changed the tables')
        await ask(dbUrl, `UPDATE payload_migrations SET name = replace(name, ' (put aside)', '')`)
        const cured = await deploy('production'); if (!cured.ok) fail('After a deployment that failed, the next one is refused: ' + tail(cured.out, 6))
        // The way back: the newest step is undone and taken again, and the tables are as they were.
        await ask(dbUrl, `UPDATE payload_migrations SET batch = 1000 WHERE id = ${last}`)
        const undone = run('pnpm', ['payload', 'migrate:down'], { ...env, VERCEL_ENV: 'production' })
        if (!undone.ok || (await shape()) === before) fail('The newest migration cannot be undone: ' + tail(undone.out, 8))
        const redone = await deploy('production'); if (!redone.ok || (await shape()) !== before) fail('After the newest migration was undone, taking it again does not make the same tables: ' + tail(redone.out, 6))
        note('Rehearsed: missing settings, an empty database, a second deployment, a preview and a laptop with the live address, a copy for a preview before and after it was cleaned, a preview with the live storage, tables that cannot be made, and the newest migration undone and taken again. Each mistake stopped before it changed anything, and the next right one went through.')
        // From here on they are the database and the storage of a site on a developer's machine: neither the server nor the command for a link says that they are the live ones.
        await ask(dbUrl, 'COMMENT ON TABLE payload_migrations IS NULL')
        store.files.delete(STORE_MARK)
        const b = run('pnpm', ['run', 'build'], { ...env, ...secrets }); if (!b.ok) return fail(tail(b.out, 40))
        note(tail(b.out, 22))
      })
      if (built.status === 'fail') throw new Error('The build failed, so the site checks cannot run.')
      server = await startServer(PORT, env)
      await check('first-account', 'The first account: not for whoever comes first, but by a link for the owner', async ({ fail, note }) => {
        const send = (path: string, body: object) => fetch(local + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
        // Somebody opens the admin before anything else. The pages have the one Payload of this copy of the site then, and the other addresses have to do with it.
        await fetch(`${local}/admin/login`)
        if ((await send('/api/users/first-register', { email: 'stranger@test.invalid', password: admin.password })).ok) fail('A stranger could make the first account and own the site')
        const made = run('pnpm', ['-s', 'owner:link', admin.email], env)
        const token = made.out.match(/\/admin\/reset\/([0-9a-f]{40})/)?.[1]
        if (!token) throw new Error('No link was made: ' + tail(made.out))
        const set = await send('/api/users/reset-password', { token, password: admin.password })
        if (!set.ok) throw new Error('The link does not set the password: ' + (await set.text()).slice(0, 300))
        note('Registration was refused; the link from “pnpm owner:link” set the password.')
      })
      await healthCheck(local, admin, store!.files)
    }

    const base = remote ?? local
    await siteChecks(base, remote ?? local, { admin: remote ? undefined : admin, build: remote ? undefined : { dir: '.next', secrets } })

    if (!remote) await plantedFaults(base, local, secrets)
    if (!remote) await templateChecks(base, admin)
    if (!remote) await storyChecks(base, admin)
    await addressChecks(base, remote ? undefined : admin, env)
    if (!remote) await adminJourneys(base, admin, 'verify-report/screens', store?.files)
    if (!remote) await outageCheck(base, dbName, sql, env)
    if (!remote) await silenceCheck(base, admin, dbName, sql, env, () => server!.log())

    for (const [id, title, why] of [
      ['visual', 'Visual regression: baselines for the templates still to be built', 'Piece, lists, collection, article, boutique, page, bridal story, commission and the blocks that show the house have baselines. The home page gets its own when it is built.'],
      ['sharing-photo', 'Sharing images carry a real photograph', 'Until the owner uploads a default sharing photograph, the sharing image shows the logo and name on the brand ground.'],
      ['media-rules', 'Every published image and film has alt text and complete provenance', 'There is no media yet. The rule is enforced at publish and covered by the integration tests.'],
    ] as const) await check(id, title, ({ wait }) => wait(why))

    if (!remote) await check('audit', 'Dependency audit', ({ fail, note, skip }) => {
      const r = run('pnpm', ['audit', '--prod', '--audit-level', 'high'])
      if (/ENOTFOUND|ECONNREFUSED|ERR_PNPM_AUDIT_BAD_RESPONSE|403|fetch failed/i.test(r.out) && !/vulnerabilit/i.test(r.out)) return skip('The audit service could not be reached from this machine.')
      if (!r.ok) fail(tail(r.out, 30)); else note(tail(r.out, 3))
    })
  } catch (e) {
    await check('engine', 'The verification run itself', ({ fail }) => fail(String((e as Error).stack ?? e) + (server ? '\n\nServer log:\n' + tail(server.log()) : '')))
  } finally {
    await cleanUp()
  }

  const unknown = [...plan.skip, ...(plan.only ?? [])].filter((id) => !results.some((r) => r.id === id))
  if (unknown.length) await check('engine', 'The names given with --skip and --only', ({ fail }) => fail(`There is no check called ${unknown.join(', ')} in this run.`))
  const summary = report(true)
  console.log(`\n${summary.passed} passed, ${summary.failed} failed, ${summary.waiting} waiting, ${summary.notRun} not run. Report: verify-report/index.html`)
  process.exit(summary.ok ? 0 : 1)
}
main()
