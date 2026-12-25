import { afterEach, describe, expect, it, vi } from 'vitest'

type F = { name?: string; type: string; fields?: F[]; flattenedFields?: F[] }
/** Every column a collection asks for, groups included. */
const columns = (fields: F[], at = ''): string[] => fields.flatMap((f) => (f.type === 'group' && f.name ? columns(f.flattenedFields ?? f.fields ?? [], `${at}${f.name}.`) : f.name ? [`${at}${f.name}`] : [])).sort()

async function tables(token: string) {
  vi.resetModules()
  vi.stubEnv('BLOB_READ_WRITE_TOKEN', token)
  const config = await (await import('@/payload.config')).default
  return Object.fromEntries(['media', 'documents'].map((slug) => [slug, columns(config.collections.find((c) => c.slug === slug)!.flattenedFields as unknown as F[])]))
}
afterEach(() => vi.unstubAllEnvs())

describe('the tables for photographs, film and papers', () => {
  it('are the same with and without storage, so the first upload on the host has a place to be recorded', async () => {
    const without = await tables('')
    const withStorage = await tables('vercel_blob_rw_teststore_abcdef')
    expect(withStorage).toEqual(without)
    for (const t of Object.values(without)) expect(t).toEqual(expect.arrayContaining(['_objectKey', 'prefix']))
  }, 60_000)
})
