import { describe, expect, it } from 'vitest'
import { isLocalDatabase, refusal } from '@/lib/liveDatabase'

describe('which database may be touched by whom', () => {
  it('only a database on this machine is altered on the fly while developing', () => {
    for (const url of ['postgres://a:b@127.0.0.1:5432/kirthi', 'postgres://a:b@localhost/kirthi', 'postgresql://a:b@[::1]:5432/kirthi']) expect(isLocalDatabase(url)).toBe(true)
    for (const url of ['postgres://a:b@db.example.com:5432/postgres', 'postgres://a:b@127.0.0.1.example.com/kirthi', 'postgres://localhost:pw@db.example.com/x', '', undefined, 'not an address']) expect(isLocalDatabase(url)).toBe(false)
  })
  it('the live database is changed by the live site alone', () => {
    const live = { live: true, empty: false, isNew: false }
    expect(refusal({ ...live, stage: 'production' })).toBeNull()
    expect(refusal({ ...live, stage: 'preview' })).toMatch(/live database/)
    expect(refusal({ ...live, stage: undefined })).toMatch(/live database/)
    expect(refusal({ live: false, empty: false, isNew: false, stage: 'preview' })).toBeNull()
  })
  it('the live site does not start over in an empty database because of a wrong address', () => {
    expect(refusal({ live: false, empty: true, isNew: false, stage: 'production' })).toMatch(/empty/)
    expect(refusal({ live: false, empty: true, isNew: true, stage: 'production' })).toBeNull()
    expect(refusal({ live: false, empty: true, isNew: false, stage: 'preview' })).toBeNull()
  })
})
