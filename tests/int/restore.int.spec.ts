import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { bySlug } from '@/lib/cms'
import config from '@/payload.config'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))

/** “Restore as a draft”, beside every earlier version in the admin: it puts something aside to read, and changes nothing on the site. */
let payload: Payload
const token: Record<string, string> = {}
const ask = async (method: string, path: string, who: string, data?: unknown) => {
  const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, { method, headers: { 'content-type': 'application/json', authorization: `JWT ${token[who]}` }, body: data ? JSON.stringify(data) : undefined }) })
  return { status: r.status, text: await r.text() }
}
/** The version of an entry that was published under this name. */
const version = async (collection: 'pieces' | 'faqs', field: string, value: string) =>
  (await payload.findVersions({ collection, where: { and: [{ [`version.${field}`]: { equals: value } }, { 'version._status': { equals: 'published' } }] } })).docs[0].id

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const c of ['audit-log', 'redirects', 'pieces', 'faqs', 'users'] as const) await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true } })
  for (const role of ['owner', 'contributor'] as const) {
    const account = { email: `${role}@restore.invalid`, password: 'a long enough pass phrase' }
    await payload.create({ collection: 'users', data: { ...account, role } })
    token[role] = (JSON.parse(await (await handleEndpoints({ config, request: new Request('http://localhost/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(account) }) })).text()) as { token: string }).token
  }
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('an earlier version, brought back as a draft', () => {
  it('may be fetched by a contributor, and the page stays as it is', async () => {
    const ring = await payload.create({ collection: 'pieces', data: { name: 'First wording', _status: 'published' } as never })
    await payload.update({ collection: 'pieces', id: ring.id, data: { name: 'Second wording', _status: 'published' } })
    const back = await ask('POST', `/pieces/versions/${await version('pieces', 'name', 'First wording')}?draft=true`, 'contributor')
    expect([back.status, back.status === 200 ? '' : back.text]).toEqual([200, ''])
    expect((await payload.findByID({ collection: 'pieces', id: ring.id, draft: true })).name).toBe('First wording')
    expect((await bySlug('pieces', ring.slug))?.name).toBe('Second wording')
    // On the site itself only an editor or the owner brings something back.
    expect((await ask('POST', `/pieces/versions/${await version('pieces', 'name', 'First wording')}`, 'contributor')).status).toBe(403)
    expect((await bySlug('pieces', ring.slug))?.name).toBe('Second wording')
  })

  it('may hold what could not be published today, so that it can be put right', async () => {
    const q = await payload.create({ collection: 'faqs', data: { question: 'Where are you?', answer: 'In Kochi and in Calicut.', _status: 'published' } })
    // As it was before the word was banned.
    const old = await version('faqs', 'question', 'Where are you?')
    await payload.db.updateVersion({ collection: 'faqs', id: old, versionData: { version: { answer: 'In a private consultation.', question: 'Where are you?', _status: 'published' } } as never })
    await payload.update({ collection: 'faqs', id: q.id, data: { answer: 'In Palarivattom and in Puthiyara.', _status: 'published' } })
    const live = await ask('POST', `/faqs/versions/${old}`, 'owner')
    expect([live.status, live.text]).toEqual([400, expect.stringContaining('private consultation')])
    expect((await ask('POST', `/faqs/versions/${old}?draft=true`, 'owner')).status).toBe(200)
    expect((await payload.findByID({ collection: 'faqs', id: q.id, draft: true })).answer).toBe('In a private consultation.')
    expect(await payload.findByID({ collection: 'faqs', id: q.id })).toMatchObject({ answer: 'In Palarivattom and in Puthiyara.', _status: 'published' })
  })

  it('and then published, leads visitors from the address they know to the one it has', async () => {
    const ring = await payload.create({ collection: 'pieces', data: { name: 'Address ring', slug: 'first-address', _status: 'published' } })
    await payload.update({ collection: 'pieces', id: ring.id, data: { slug: 'second-address', _status: 'published' } })
    const leads = async () => (await payload.find({ collection: 'redirects' })).docs.map((r) => `${r.from} ${r.to}`)
    expect(await leads()).toEqual(['/shop/first-address /shop/second-address'])
    expect((await ask('POST', `/pieces/versions/${await version('pieces', 'slug', 'first-address')}?draft=true`, 'owner')).status).toBe(200)
    expect((await bySlug('pieces', 'second-address'))?.id).toBe(ring.id)
    await payload.update({ collection: 'pieces', id: ring.id, data: { _status: 'published' } })
    expect((await bySlug('pieces', 'first-address'))?.id).toBe(ring.id)
    expect(await leads()).toEqual(['/shop/second-address /shop/first-address'])
  })

  it('keeps the address the entry has now, when the one it had belongs to another by this time', async () => {
    const ring = await payload.create({ collection: 'pieces', data: { name: 'Lotus ring', shortDescription: 'As it was.', _status: 'published' } as never })
    await payload.update({ collection: 'pieces', id: ring.id, data: { slug: 'lotus-ring-of-1998', shortDescription: 'As it is.', _status: 'published' } })
    const other = await payload.create({ collection: 'pieces', data: { name: 'Lotus ring', slug: 'lotus-ring', _status: 'published' } })
    const old = (await payload.findVersions({ collection: 'pieces', where: { and: [{ parent: { equals: ring.id } }, { 'version.slug': { equals: 'lotus-ring' } }] } })).docs[0].id
    for (const how of ['?draft=true', '']) {
      const back = await ask('POST', `/pieces/versions/${old}${how}`, 'owner')
      expect([how, back.status, back.status === 200 ? '' : back.text]).toEqual([how, 200, ''])
      expect(await payload.findByID({ collection: 'pieces', id: ring.id, draft: true })).toMatchObject({ slug: 'lotus-ring-of-1998', shortDescription: 'As it was.' })
    }
    expect([(await bySlug('pieces', 'lotus-ring-of-1998'))?.id, (await bySlug('pieces', 'lotus-ring'))?.id]).toEqual([ring.id, other.id])
    // The address that waits in a draft may be another’s by now as well. Then it is the one the site has.
    await payload.update({ collection: 'pieces', id: ring.id, draft: true, data: { slug: 'lotus-ring-of-2001', _status: 'draft' } })
    await payload.create({ collection: 'pieces', data: { name: 'Lotus ring', slug: 'lotus-ring-of-2001', _status: 'published' } })
    const back = await ask('POST', `/pieces/versions/${old}`, 'owner')
    expect([back.status, back.status === 200 ? '' : back.text]).toEqual([200, ''])
    expect((await bySlug('pieces', 'lotus-ring-of-1998'))?.id).toBe(ring.id)
  })
})
