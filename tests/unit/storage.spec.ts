import { afterEach, describe, expect, it, vi } from 'vitest'

type F = { name?: string; type: string; defaultValue?: unknown; fields?: F[]; flattenedFields?: F[] }
/** Every column a collection asks for, groups included, and what stands in it when nothing is given: the database knows that too. */
const columns = (fields: F[], at = ''): string[] => fields.flatMap((f) => (f.type === 'group' && f.name ? columns(f.flattenedFields ?? f.fields ?? [], `${at}${f.name}.`) : f.name ? [`${at}${f.name}${typeof f.defaultValue === 'string' ? ` = “${f.defaultValue}”` : ''}`] : [])).sort()

async function tables(open: string, papers = '') {
  vi.resetModules()
  vi.stubEnv('BLOB_READ_WRITE_TOKEN', open)
  vi.stubEnv('PAPERS_READ_WRITE_TOKEN', papers)
  const config = await (await import('@/payload.config')).default
  return Object.fromEntries(['media', 'documents'].map((slug) => [slug, columns(config.collections.find((c) => c.slug === slug)!.flattenedFields as unknown as F[])]))
}
afterEach(() => vi.unstubAllEnvs())

describe('the tables for photographs, film and papers', () => {
  it('are the same with and without storage, open or locked, so the first upload on the host has a place to be recorded', async () => {
    const OPEN = 'vercel_blob_rw_teststore_abcdef', PAPERS = 'vercel_blob_rw_testpapers_abcdef', without = await tables('')
    for (const [open, papers] of [[OPEN, ''], [OPEN, PAPERS], ['', PAPERS]]) expect(await tables(open, papers)).toEqual(without)
    for (const t of Object.values(without)) expect(t).toEqual(expect.arrayContaining(['_objectKey', 'prefix = “”']))
  }, 60_000)
})
