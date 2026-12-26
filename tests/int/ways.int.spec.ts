import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'

/**
 * A save can arrive with any mix of marks: “draft”, “autosave”, a state or none. The admin uses five of them, but whoever
 * is signed in can send every one. Whatever the mix, a contributor never changes the site, a change of the site leaves
 * its line in the log and is seen by visitors, and a draft leaves neither.
 */
const refreshed = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ revalidatePath: refreshed }))

let payload: Payload
const tokens: Record<string, string> = {}
const send = async (role: string, method: string, path: string, data?: unknown) => {
  const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, { method, headers: { 'content-type': 'application/json', ...(tokens[role] ? { authorization: `JWT ${tokens[role]}` } : {}) }, body: data ? JSON.stringify(data) : undefined }) })
  return { status: r.status, json: (await r.json()) as { doc?: { id: number }; token?: string } }
}
const newest = async () => Number((await payload.find({ collection: 'audit-log', sort: '-id', limit: 1, depth: 0 })).docs[0]?.id ?? 0)
const linesSince = async (id: number) => (await payload.find({ collection: 'audit-log', where: { id: { greater_than: id } }, sort: 'id', depth: 0 })).docs.map((l) => String(l.action))

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const role of ['owner', 'editor', 'contributor'] as const) {
    const account = { email: `${role}@ways.invalid`, password: 'a long enough pass phrase' }
    await payload.create({ collection: 'users', data: { ...account, role } })
    tokens[role] = (await send('', 'POST', '/users/login', account)).json.token!
  }
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

const MARKS = ['', 'draft=true', 'autosave=true', 'draft=true&autosave=true', 'draft=false&autosave=true', 'draft=1&autosave=1', 'draft=true&publishAllLocales=true', 'draft=true&unpublishAllLocales=true']
const STATES = [undefined, 'draft', 'published', null, 'changed'] as const

describe('every way to save a piece that is on the site', () => {
  for (const role of ['contributor', 'editor']) for (const mark of MARKS) it(`${role}, ${mark || 'no mark'}`, async () => {
    for (const state of STATES) {
      const id = (await send('owner', 'POST', '/pieces', { name: 'Shown ring', reference: 'as on the site', _status: 'published' })).json.doc!.id
      const line = await newest(); refreshed.mockClear()
      const { status } = await send(role, 'PATCH', `/pieces/${id}${mark && `?${mark}`}`, { reference: 'changed', ...(state === undefined ? {} : { _status: state }) })
      const now = await payload.findByID({ collection: 'pieces', id, draft: false, depth: 0 }), lines = await linesSince(line)
      const siteChanged = now._status !== 'published' || now.reference !== 'as on the site', way = `${mark} with the state ${state}: ${status}`
      if (role === 'contributor') expect(siteChanged, way).toBe(false)
      expect([refreshed.mock.calls.length > 0, lines.some((l) => ['published', 'unpublished', 'updated'].includes(l))], way).toEqual(siteChanged ? [true, true] : [false, lines.includes('updated')])
      await payload.delete({ collection: 'pieces', id })
    }
  }, 60_000)
})

it('the log cannot be passed by with the mark of an automatic save', async () => {
  const other = await payload.create({ collection: 'users', data: { email: 'other@ways.invalid', password: 'a long enough pass phrase', role: 'contributor' } })
  const author = await payload.create({ collection: 'authors', data: { name: 'An author', credentials: 'Tester' } })
  const piece = await payload.create({ collection: 'pieces', data: { name: 'A ring', _status: 'published' } as never })
  for (const [path, data, says] of [[`/users/${other.id}`, { role: 'editor' }, 'updated'], [`/authors/${author.id}`, { name: 'Another name' }, 'updated'], [`/pieces/${piece.id}`, { _status: 'draft', deletedAt: new Date().toISOString() }, 'put in the trash']] as const) {
    const line = await newest()
    expect((await send('owner', 'PATCH', `${path}?draft=true&autosave=true`, data)).status, path).toBe(200)
    expect(await linesSince(line), path).toEqual([says])
  }
})

it('what is thrown away with the mark of a draft is gone for visitors as well, and comes back as a whole', async () => {
  for (const mark of ['draft=true', 'draft=true&autosave=true']) for (const one of [true, false]) {
    const { id } = await payload.create({ collection: 'pieces', data: { name: 'Thrown away', _status: 'published' } as never })
    // The one has a change that waits, so what is thrown away calls itself a draft, and visitors have it before them all the same.
    if (one) expect((await send('owner', 'PATCH', `/pieces/${id}?draft=true`, { reference: 'waits', _status: 'draft' })).status).toBe(200)
    refreshed.mockClear()
    // What the pages read, and what the lists of the admin show.
    const there = async () => (await Promise.all([false, true].map((draft) => payload.find({ collection: 'pieces', where: { id: { equals: id } }, draft, depth: 0 })))).map((r) => r.docs[0]?._status ?? 'gone')
    const path = (more: string) => (one && !more ? `/pieces/${id}?${mark}` : `/pieces?where[id][equals]=${id}&${mark}${more}`)
    expect((await send('owner', 'PATCH', path(''), { deletedAt: new Date().toISOString() })).status).toBe(200)
    expect([...(await there()), refreshed.mock.calls.length > 0], mark).toEqual(['gone', 'gone', true])
    expect((await send('owner', 'PATCH', path('&trash=true'), { deletedAt: null, _status: 'draft' })).status).toBe(200)
    expect(await there(), mark).toEqual(['draft', 'draft'])
  }
})
