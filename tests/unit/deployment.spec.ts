import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { notReached, notReady, worthKnowing } from '@/lib/deployment'

const node = { running: '22.30.1', pinned: '22.23.5\n' }
const live = { VERCEL_ENV: 'production', DATABASE_URL: 'postgres://house:word@db.example.com:6543/postgres?sslmode=require&uselibpqcompat=true', PAYLOAD_SECRET: 'x'.repeat(32), NEXT_PUBLIC_SITE_URL: 'https://kirthidiamonds.com', CRON_SECRET: 'y'.repeat(16), BLOB_READ_WRITE_TOKEN: 'z' }
const PAPERS = 'vercel_blob_rw_papersstore_def'
const named = (settings: Record<string, string | undefined>, n = node) => notReady(settings, n).map((g) => g.split(' ')[0])

describe('a deployment', () => {
  it('goes ahead when everything is there, on any smaller version of the same Node', () => { expect(notReady(live, node)).toEqual([]) })
  it('names everything the live site lacks, at once', () => {
    expect(named({ VERCEL_ENV: 'production' })).toEqual(['DATABASE_URL', 'PAYLOAD_SECRET', 'NEXT_PUBLIC_SITE_URL', 'CRON_SECRET', 'BLOB_READ_WRITE_TOKEN'])
  })
  it('says what to do with the address the host has made, which has another name than the site reads', () => {
    const [gap] = notReady({ ...live, DATABASE_URL: undefined, POSTGRES_URL: 'postgres://house:word@db.example.com:6543/postgres' }, node)
    expect(gap).toMatch(/^DATABASE_URL is not set.*POSTGRES_URL.*Copy its value into a setting called DATABASE_URL/)
    expect(gap).not.toMatch(/word|db\.example/)
  })
  it('asks a preview only for what it cannot do without', () => { expect(named({ VERCEL_ENV: 'preview' })).toEqual(['DATABASE_URL', 'PAYLOAD_SECRET']) })
  it('stops on another Node, which has already left this house with an empty page once', () => { expect(notReady(live, { ...node, running: '24.1.0' })).toEqual([expect.stringMatching(/Node 24\.1\.0.*Choose 22\.x/)]) })
  // The first five are no address of a live site. The others are, and each of them once left the site out of search or its staff unable to save.
  it.each(['http://localhost:3000', 'https://localhost', 'kirthidiamonds.com', 'http://kirthidiamonds.com', 'https://kirthidiamonds.com/shop',
    'https://kirthidiamonds.com/', 'https://www.kirthidiamonds.com', 'https://Kirthidiamonds.com', 'https://kirthidiamonds.com:443', ' https://kirthidiamonds.com', 'https://kirthidiamonds.com?x'])('does not take “%s” for the address of the site', (NEXT_PUBLIC_SITE_URL) => {
    expect(named({ ...live, NEXT_PUBLIC_SITE_URL })).toEqual(['NEXT_PUBLIC_SITE_URL'])
    expect(named({ ...live, VERCEL_ENV: 'preview', NEXT_PUBLIC_SITE_URL })).toEqual(['NEXT_PUBLIC_SITE_URL'])
  })
  it('takes the address of the host, which is the only one before the move', () => { expect(notReady({ ...live, NEXT_PUBLIC_SITE_URL: 'https://kirthi-new.vercel.app' }, node)).toEqual([]) })
  it('speaks to a database on another machine only in code', () => {
    const at = (DATABASE_URL: string, VERCEL_ENV = 'production') => named({ ...live, DATABASE_URL, VERCEL_ENV })
    for (const end of ['', '?sslmode=disable', '?sslmode=prefer', '?sslmode=', '?pgbouncer=true']) for (const stage of ['production', 'preview']) expect(at(`postgres://a:b@db.example.com:5432/x${end}`, stage), end).toEqual(['DATABASE_URL'])
    for (const end of ['?sslmode=require', '?sslmode=no-verify', '?sslmode=verify-full&sslrootcert=ca.crt', '?ssl=true']) expect(at(`postgres://a:b@db.example.com:5432/x${end}`), end).toEqual([])
    expect(at('postgres://a:b@127.0.0.1:5432/x')).toEqual([])
    expect(at('db.example.com')).toEqual(['DATABASE_URL'])
  })
  it('wants a key of another store for papers, wherever it is set', () => {
    const OPEN = 'vercel_blob_rw_openstore_abc'
    for (const VERCEL_ENV of ['production', 'preview']) {
      const gaps = (PAPERS_READ_WRITE_TOKEN: string) => notReady({ ...live, VERCEL_ENV, BLOB_READ_WRITE_TOKEN: OPEN, PAPERS_READ_WRITE_TOKEN }, node)
      expect(gaps(PAPERS)).toEqual([])
      expect(gaps(OPEN)).toEqual([expect.stringMatching(/^PAPERS_READ_WRITE_TOKEN opens the same store as BLOB_READ_WRITE_TOKEN/)])
      expect(gaps('vercel_blob_rw_openstore_another')).toEqual([expect.stringMatching(/opens the same store/)])
      expect(gaps('a password')).toEqual([expect.stringMatching(/^PAPERS_READ_WRITE_TOKEN is not the key of a file store/)])
      // What is said is read by whoever sees the log of the host, so no key stands in it.
      expect(gaps(OPEN).join()).not.toContain('_abc')
    }
  })
  it('says how the address has to end when the database signs for itself', () => {
    expect(notReached(new Error('self-signed certificate in certificate chain'))).toBe('The database cannot be reached: self-signed certificate in certificate chain. Write ?sslmode=require&uselibpqcompat=true behind its address.')
    expect(notReached(new Error('timeout expired'))).toBe('The database cannot be reached: timeout expired')
  })
  it('says what will be missing without stopping for it', () => {
    expect(worthKnowing(live)).toEqual([expect.stringMatching(/^SMTP_HOST/), expect.stringMatching(/^PAPERS_READ_WRITE_TOKEN.*no signed papers/), expect.stringMatching(/^INDEXNOW_KEY/)])
    expect(worthKnowing({ ...live, SMTP_HOST: 'm', INDEXNOW_KEY: 'k', PAPERS_READ_WRITE_TOKEN: PAPERS, NEW_DATABASE: 'yes' })).toEqual([expect.stringMatching(/^NEW_DATABASE/)])
    expect(worthKnowing({ VERCEL_ENV: 'preview' })).toEqual([])
    expect(worthKnowing({ VERCEL_ENV: 'preview', SMTP_HOST: 'm' })).toEqual([expect.stringMatching(/^SMTP_HOST is set for this trial/)])
  })
  it('says when online buying has only some of its settings, in a trial as well, and nothing when it has none or all', () => {
    const quiet = { ...live, SMTP_HOST: 'm', INDEXNOW_KEY: 'k', PAPERS_READ_WRITE_TOKEN: PAPERS }, all = { RAZORPAY_KEY_ID: 'a', RAZORPAY_KEY_SECRET: 'b', RAZORPAY_WEBHOOK_SECRET: 'c', NEXT_SERVER_ACTIONS_ENCRYPTION_KEY: 'd' }
    for (const at of [quiet, { VERCEL_ENV: 'preview' }]) {
      expect([worthKnowing(at), worthKnowing({ ...at, ...all })]).toEqual([[], []])
      expect(worthKnowing({ ...at, ...all, RAZORPAY_KEY_SECRET: '', NEXT_SERVER_ACTIONS_ENCRYPTION_KEY: undefined })).toEqual([expect.stringMatching(/^Online buying has only some of its four settings\. Not set: RAZORPAY_KEY_SECRET, NEXT_SERVER_ACTIONS_ENCRYPTION_KEY\./)])
    }
  })
})

describe('what the host is told', () => {
  const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as { buildCommand: string; crons: { path: string }[] }
  it('is to bring the database up to date before it builds', () => {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }
    expect(scripts[vercel.buildCommand.replace(/^pnpm (run )?/, '')]).toMatch(/^tsx scripts\/deploy-database\.ts && pnpm build$/)
  })
  it('is to call addresses that exist', () => {
    for (const { path: p } of vercel.crons) if (p !== '/api/payload-jobs/run') expect(existsSync(`src/app/(frontend)${p}/route.ts`), p).toBe(true)
  })
})

describe('a version that waits to go live', () => {
  const live = readFileSync('.github/workflows/live.yml', 'utf8'), sent = { GITHUB_EVENT_NAME: 'repository_dispatch', ADDRESS: 'https://kirthi-new-a1b2c3.vercel.app', COMMIT: 'c0ffee', RUN: 'https://github.test/run/7' }
  /** The lines of a step, as GitHub hands them to bash, run beside a stand-in for GitHub's own command that notes what it is asked. */
  const step = (name: string, env: Record<string, string>, answer = 'true') => {
    const lines = live.split(`- name: ${name}\n`)[1].split('\n'), from = lines.indexOf('        run: |') + 1, to = lines.findIndex((l, i) => i >= from && !/^( {10}|$)/.test(l))
    const bin = mkdtempSync(path.join(tmpdir(), 'live-'))
    try {
      writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\necho "$*" >> "${bin}/asked"\necho ${answer}\n`, { mode: 0o755 })
      const r = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', lines.slice(from, to).join('\n')], { env: { PATH: `${bin}:${process.env.PATH}`, GITHUB_REPOSITORY: 'house/site', ...env } as never, encoding: 'utf8' })
      return { code: r.status, said: r.stdout + r.stderr, asked: existsSync(`${bin}/asked`) ? readFileSync(`${bin}/asked`, 'utf8') : '' }
    } finally { rmSync(bin, { recursive: true }) }
  }
  const FIRST = 'Is there an address, and does the report stay in the house', LAST = 'Tell the host how it ended'

  it('is checked as soon as the host has built it, with the tests of its own commit', () => {
    expect(live).toMatch(/repository_dispatch:\n +types: \['vercel\.deployment\.ready'\]/)
    expect(live).toContain("github.event.client_payload.environment == 'production'")
    expect(live).toContain('ref: ${{ env.COMMIT }}')
    expect(step(FIRST, sent)).toMatchObject({ code: 0, said: expect.stringContaining('Checking https://kirthi-new-a1b2c3.vercel.app') })
  })
  it('and nothing but a version at the host is, because the key of the house goes with every question', () => {
    for (const ADDRESS of ['https://example.com', 'https://example.com/a.vercel.app', 'https://a.vercel.app.example.com', 'https://a.vercel.app@example.com', 'http://a.vercel.app', 'https://a.vercel.app/x', '']) expect(step(FIRST, { ...sent, ADDRESS }).code, ADDRESS).toBe(1)
    // A person who starts the check may name any address.
    expect(step(FIRST, { ...sent, GITHUB_EVENT_NAME: 'workflow_dispatch', ADDRESS: 'https://kirthidiamonds.com' }).code).toBe(0)
  })
  it('is not checked while everybody could read what is wrong with it', () => { expect(step(FIRST, sent, 'false')).toMatchObject({ code: 1, said: expect.stringContaining('This repository is public') }) })
  it('is let through only by a check that passed: one that failed or was broken off holds it', () => {
    const told = (RESULT: string) => step(LAST, { ...sent, RESULT }).asked
    expect(told('success')).toMatch(/repos\/house\/site\/statuses\/c0ffee .*state=success .*context=candidate/)
    for (const how of ['failure', 'cancelled', '']) expect(told(how), how).toMatch(/state=failure .*context=candidate/)
    expect(live.split(`- name: ${LAST}\n`)[1].split('\n')[0]).toBe("        if: always() && github.event_name == 'repository_dispatch'")
    expect(live).toMatch(/permissions:\n +contents: read\n +statuses: write/)
  })
  it('has the same name at the host as the runbook says', () => {
    expect(readFileSync('docs/runbook.md', 'utf8')).toMatch(/`candidate` and `verify`/)
    expect(readFileSync('.github/workflows/verify.yml', 'utf8')).toMatch(/^jobs:\n(?:.*\n)*? {2}verify:$/m)
  })
})

const listed = [...readFileSync('.env.example', 'utf8').matchAll(/^#? ?([A-Z][A-Z_0-9]+)=/gm)].map((m) => m[1])

describe('.env.example', () => {
  it('lists every setting the code reads, and no other', () => {
    const files = ['src', 'scripts'].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => /\.(ts|tsx|mts)$/.test(f)).map((f) => path.join(d, f))).concat('next.config.ts', 'vitest.setup.ts')
    // Set by the machine, the host or the tools themselves; nobody types them.
    // RAZORPAY_API is the address of a stand-in for Razorpay, which only the checks set.
    // The key for previews is given as well, and named all the same: it is a secret, and the checks look for every secret that is named there.
    const given = /^(CI|NODE_ENV|NEXT_RUNTIME|NEXT_PHASE|GITHUB_STEP_SUMMARY|HOUSE_NUMBERS|POSTGRES_URL|RAZORPAY_API|VERCEL(?!_AUTOMATION_BYPASS_SECRET$)(_\w+)?)$/
    const read = new Set(files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(?:process\.env|settings|env)\.([A-Z][A-Z_0-9]+)\b/g)].map((m) => m[1])).filter((n) => !given.test(n)))
    expect([...listed].sort()).toEqual([...read].sort())
  })
})

describe('the runbook', () => {
  const runbook = readFileSync('docs/runbook.md', 'utf8'), says = (word: string) => expect(runbook).toContain(`\`${word}\``)
  it('explains every setting', () => listed.forEach(says))
  it('explains every word with which /health says that something is wrong', () => {
    const answers = readFileSync('src/lib/health.ts', 'utf8').match(/^export type Health = .*$/m)![0]
    const words = [...answers.matchAll(/(\w+)\??: ('[^;}]+)/g)].flatMap(([, part, all]) => [...all.matchAll(/'([^']+)'/g)].filter(([, w]) => w !== 'ok').map(([, w]) => `${part}: ${w}`))
    expect(words.length).toBeGreaterThan(5)
    words.forEach(says)
  })
  it('points to chapters and commands that exist', () => {
    const chapters = [...runbook.matchAll(/^## (.+)$/gm)].map((m) => `#${m[1].toLowerCase().replace(/[^\w -]/g, '').replaceAll(' ', '-')}`)
    for (const [, to] of runbook.matchAll(/\]\((#[^)]+)\)/g)) expect(chapters).toContain(to)
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }
    for (const [, command] of runbook.matchAll(/pnpm ([a-z]+(?::[a-z]+)?)/g)) expect(['install', 'audit', 'outdated', ...Object.keys(scripts)]).toContain(command)
  })
})
