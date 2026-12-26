import { afterEach, describe, expect, it, vi } from 'vitest'

/** How long a question to the database may take, with these settings around it. */
const limit = async (settings: Record<string, string>) => {
  vi.resetModules()
  for (const name of ['NEXT_RUNTIME', 'NEXT_PHASE', 'NODE_ENV']) vi.stubEnv(name, settings[name] ?? '')
  return (await import('@/lib/database')).pool().query_timeout
}
afterEach(() => { vi.unstubAllEnvs() })

describe('the time that the database is given', () => {
  it('is short where visitors wait', async () => { expect(await limit({ NEXT_RUNTIME: 'nodejs', NODE_ENV: 'production' })).toBe(5000) })
  it.each([
    ['a build, which reads every page at once', { NEXT_RUNTIME: 'nodejs', NODE_ENV: 'production', NEXT_PHASE: 'phase-production-build' }],
    ['a command such as “payload migrate”', { NODE_ENV: 'production' }],
    ['a developer’s machine, where the tables are changed while the site starts', { NEXT_RUNTIME: 'nodejs', NODE_ENV: 'development' }],
  ])('has no end for %s', async (_, settings) => { expect(await limit(settings)).toBeUndefined() })
})
