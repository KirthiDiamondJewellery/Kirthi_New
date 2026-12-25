import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { notReady, worthKnowing } from '@/lib/deployment'

const node = { running: '22.30.1', pinned: '22.23.5\n' }
const live = { VERCEL_ENV: 'production', DATABASE_URL: 'postgres://x', PAYLOAD_SECRET: 'x'.repeat(32), NEXT_PUBLIC_SITE_URL: 'https://kirthidiamonds.com', CRON_SECRET: 'y'.repeat(16), BLOB_READ_WRITE_TOKEN: 'z' }
const named = (settings: Record<string, string | undefined>, n = node) => notReady(settings, n).map((g) => g.split(' ')[0])

describe('a deployment', () => {
  it('goes ahead when everything is there, on any smaller version of the same Node', () => { expect(notReady(live, node)).toEqual([]) })
  it('names everything the live site lacks, at once', () => {
    expect(named({ VERCEL_ENV: 'production' })).toEqual(['DATABASE_URL', 'PAYLOAD_SECRET', 'NEXT_PUBLIC_SITE_URL', 'CRON_SECRET', 'BLOB_READ_WRITE_TOKEN'])
  })
  it('asks a preview only for what it cannot do without', () => { expect(named({ VERCEL_ENV: 'preview' })).toEqual(['DATABASE_URL', 'PAYLOAD_SECRET']) })
  it('stops on another Node, which has already left this house with an empty page once', () => { expect(notReady(live, { ...node, running: '24.1.0' })).toEqual([expect.stringMatching(/Node 24\.1\.0.*Choose 22\.x/)]) })
  it.each(['http://localhost:3000', 'https://localhost', 'kirthidiamonds.com', 'http://kirthidiamonds.com', 'https://kirthidiamonds.com/shop'])('does not take %s for the address of the live site', (NEXT_PUBLIC_SITE_URL) => {
    expect(named({ ...live, NEXT_PUBLIC_SITE_URL })).toEqual(['NEXT_PUBLIC_SITE_URL'])
  })
  it('says what will be missing without stopping for it', () => {
    expect(worthKnowing(live)).toHaveLength(2)
    expect(worthKnowing({ ...live, SMTP_HOST: 'm', INDEXNOW_KEY: 'k', NEW_DATABASE: 'yes' })).toEqual([expect.stringMatching(/^NEW_DATABASE/)])
    expect(worthKnowing({ VERCEL_ENV: 'preview' })).toEqual([])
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

describe('.env.example', () => {
  it('lists every setting the code reads, and no other', () => {
    const files = ['src', 'scripts'].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => /\.(ts|tsx|mts)$/.test(f)).map((f) => path.join(d, f))).concat('next.config.ts', 'vitest.setup.ts')
    // Set by the machine, the host or the tools themselves; nobody types them.
    // The key for previews is given as well, and named all the same: it is a secret, and the checks look for every secret that is named there.
    const given = /^(CI|NODE_ENV|NEXT_RUNTIME|GITHUB_STEP_SUMMARY|HOUSE_NUMBERS|VERCEL(?!_AUTOMATION_BYPASS_SECRET$)(_\w+)?)$/
    const read = new Set(files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(?:process\.env|settings|env)\.([A-Z][A-Z_0-9]+)\b/g)].map((m) => m[1])).filter((n) => !given.test(n)))
    const listed = [...readFileSync('.env.example', 'utf8').matchAll(/^#? ?([A-Z][A-Z_0-9]+)=/gm)].map((m) => m[1])
    expect(listed.sort()).toEqual([...read].sort())
  })
})
