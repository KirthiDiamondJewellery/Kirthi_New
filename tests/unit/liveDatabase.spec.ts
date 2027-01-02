import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isLocalDatabase, refusal } from '@/lib/liveDatabase'

describe('which database may be touched by whom', () => {
  it('only a database on this machine is altered on the fly while developing', () => {
    for (const url of ['postgres://a:b@127.0.0.1:5432/kirthi', 'postgres://a:b@localhost/kirthi', 'postgresql://a:b@[::1]:5432/kirthi']) expect(isLocalDatabase(url)).toBe(true)
    for (const url of ['postgres://a:b@db.example.com:5432/postgres', 'postgres://a:b@127.0.0.1.example.com/kirthi', 'postgres://localhost:pw@db.example.com/x', '', undefined, 'not an address']) expect(isLocalDatabase(url)).toBe(false)
  })
  it('the live database is changed by the live site alone', () => {
    expect(refusal({ owner: 'live', stage: 'production' })).toBeNull()
    for (const stage of ['preview', 'development', undefined]) expect(refusal({ owner: 'live', stage })).toMatch(/live database/)
    expect(refusal({ owner: null, stage: 'preview' })).toBeNull()
  })
  it('the few commands that are made for the live database are named where it refuses the others, and in the runbook', () => {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }
    const open = Object.keys(scripts).filter((name) => { const [file] = /scripts\/[\w-]+\.ts/.exec(scripts[name]) ?? []; return file && /^(thisIsForTheLiveSite|begin)\(\)$/m.test(readFileSync(file, 'utf8')) })
    const named = (words: string) => [...words.matchAll(/pnpm ((?:owner|load):\w+)/g)].map((m) => m[1])
    expect(named(refusal({ owner: 'live' })!).sort()).toEqual(open.sort())
    expect(named(/^.*commands write into the live database.*$/m.exec(readFileSync('docs/runbook.md', 'utf8'))![0]).sort()).toEqual(open.sort())
  })
  it('a copy of it is used by nobody until the customers are out of it, unless it takes the place of the live one', () => {
    for (const stage of ['preview', undefined]) expect(refusal({ owner: 'copy', stage })).toMatch(/still holds customers.*pnpm clean:copy/)
    expect(refusal({ owner: 'copy', stage: 'production' })).toBeNull()
  })
  it('the live site does not start over in an empty database because of a wrong address', () => {
    expect(refusal({ owner: null, empty: true, stage: 'production' })).toMatch(/empty/)
    expect(refusal({ owner: null, empty: true, isNew: true, stage: 'production' })).toBeNull()
    expect(refusal({ owner: null, empty: true, stage: 'preview' })).toBeNull()
  })
})
