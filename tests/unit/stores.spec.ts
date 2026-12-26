import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hasStore, heldBack, isLocked, keyOf, newFolder, papersKey } from '@/lib/stores'

/** Which key the site takes for which file. A mistake here would not be noticed: the host answers "gone" to a deletion in the wrong store. */
const OPEN = 'vercel_blob_rw_openstore_abc', PAPERS = 'vercel_blob_rw_papersstore_def'
const keys = (open: string, papers: string) => { vi.stubEnv('BLOB_READ_WRITE_TOKEN', open); vi.stubEnv('PAPERS_READ_WRITE_TOKEN', papers) }
beforeEach(() => keys(OPEN, PAPERS))
afterEach(() => { vi.unstubAllEnvs() })

describe('the key of a file', () => {
  it('is that of the store it lies in', () => {
    expect([keyOf('media', 'a/ring.webp'), keyOf('documents', 'a/old.pdf'), keyOf('documents', 'locked/a/new.pdf')]).toEqual([OPEN, OPEN, PAPERS])
  })
  it('is never the one for papers when it is a photograph, whatever place it names', () => {
    expect([isLocked('media', 'locked/a/ring.webp'), keyOf('media', 'locked/a/ring.webp')]).toEqual([false, OPEN])
  })
  it('is never another one, and never none, when its own is not set', () => {
    keys(OPEN, '')
    expect(() => keyOf('documents', 'locked/a/new.pdf')).toThrow('The key of the locked file store is not set.')
    keys('', PAPERS)
    expect(() => keyOf('documents', 'a/old.pdf')).toThrow('The key of the open file store is not set.')
    expect(() => keyOf('media', 'a/ring.webp')).toThrow()
  })
  it('for papers counts only when it opens another store than the first', () => {
    for (const same of [OPEN, 'vercel_blob_rw_openstore_another', 'vercel_blob_rw_OpenStore_abc']) { keys(OPEN, same); expect([papersKey(), heldBack('Consent')]).toEqual([null, expect.any(String)]) }
  })
})

describe('a paper that is about to be sent', () => {
  it('is held back only while there is an open store and no locked one', () => {
    const answers = () => ['Consent', 'Certificate', 'Other', undefined, 'anything'].map((k) => Boolean(heldBack(k)))
    expect(answers()).toEqual([false, false, false, false, false])
    keys(OPEN, '')
    expect(answers()).toEqual([true, false, false, true, true])
    for (const papers of ['', PAPERS]) { keys('', papers); expect(answers()).toEqual([false, false, false, false, false]) }
  })
  it('gets a folder in the locked part, and never the same one twice', () => {
    expect(newFolder('documents')).toMatch(/^locked\/[0-9a-f-]{36}$/)
    expect(newFolder('documents')).not.toBe(newFolder('documents'))
    expect(newFolder('media')).toMatch(/^[0-9a-f-]{36}$/)
    keys(OPEN, '')
    expect(newFolder('documents')).toMatch(/^[0-9a-f-]{36}$/)
  })
  it('lies in a folder of the computer when there is no store', () => {
    const both = () => [hasStore('media'), hasStore('documents')]
    expect(both()).toEqual([true, true])
    keys('', PAPERS); expect(both()).toEqual([false, true])
    keys('', ''); expect(both()).toEqual([false, false])
  })
})
