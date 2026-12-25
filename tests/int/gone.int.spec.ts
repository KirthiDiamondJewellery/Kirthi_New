import { getPayload, handleEndpoints, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { bySlug } from '@/lib/cms'
import config from '@/payload.config'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))

/** A section may point to something that has been deleted since: a piece that is no longer made, or a picture that only an earlier version still names. */
let payload: Payload, png: Buffer, token = ''
type Section = Record<string, unknown> & { pieces?: unknown[]; media?: unknown }
type Json = Record<string, unknown> & { doc?: { id: number; layout?: Section[] }; layout?: Section[]; errors?: { message: string; data?: { errors?: { message: string; path: string }[] } }[] }
const ask = async (method: string, path: string, data?: unknown) => {
  const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, { method, headers: { 'content-type': 'application/json', authorization: `JWT ${token}` }, body: data ? JSON.stringify(data) : undefined }) })
  const json = (await r.json()) as Json
  return { status: r.status, json, says: json.errors?.map((e) => [e.message, ...(e.data?.errors ?? []).map((x) => `${x.path}: ${x.message}`)].join(' ')).join(' ') ?? '' }
}
const picture = async (name: string) => payload.create({ collection: 'media', data: { alt: `Picture ${name}`, provenance: 'original', source: 'Studio', takenOn: '2026-01-01' } as never, file: { data: png, mimetype: 'image/png', name: `${name}.png`, size: png.length } })
const piece = async (name: string) => payload.create({ collection: 'pieces', data: { name, _status: 'published' } as never })
const form = async (id: number) => (await ask('GET', `/pages/${id}?depth=0&draft=true`)).json.layout!
const chosen = (layout: Section[] | null | undefined) => (layout?.[0].pieces ?? []).map((p) => (typeof p === 'object' ? (p as { name: string }).name : p))

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  png = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#aa8844' } }).png().toBuffer()
  const account = { email: 'owner@gone.invalid', password: 'a long enough pass phrase' }
  await payload.create({ collection: 'users', data: { ...account, role: 'owner' } })
  token = ((await ask('POST', '/users/login', account)).json as { token: string }).token
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('what a section points to, once it is deleted', () => {
  it('a piece leaves the page at once, and the section at the next save', async () => {
    const [stays, goes] = [await piece('Stays'), await piece('Goes')]
    const page = await ask('POST', '/pages', { title: 'With pieces', layout: [{ blockType: 'pieceSelection', pieces: [stays.id, goes.id] }], _status: 'published' })
    const id = page.json.doc!.id, onSite = async () => (await bySlug('pages', 'with-pieces')) as unknown as { layout: Section[] }
    expect(chosen((await onSite()).layout)).toEqual(['Stays', 'Goes'])

    // In the trash it is off the page, but still chosen: brought back, it stands where it stood.
    await ask('PATCH', `/pieces/${goes.id}`, { deletedAt: new Date().toISOString() })
    expect((await onSite()).layout[0].pieces!.filter((p) => p && typeof p === 'object')).toHaveLength(1)
    await ask('PATCH', `/pages/${id}`, { title: 'With pieces, still', _status: 'published' })
    expect(chosen(await form(id))).toEqual([stays.id, goes.id])

    await ask('DELETE', `/pieces/${goes.id}?trash=true`)
    expect((await onSite()).layout[0].pieces!.filter((p) => p && typeof p === 'object')).toHaveLength(1)
    const saved = await ask('PATCH', `/pages/${id}`, { layout: await form(id), _status: 'published' })
    expect([saved.status, saved.says]).toEqual([200, ''])
    expect(chosen(await form(id))).toEqual([stays.id])
  })

  it('a picture that an earlier version names is missed when that version comes back', async () => {
    const [first, second] = [await picture('first'), await picture('second')]
    const id = (await ask('POST', '/pages', { title: 'With a picture', layout: [{ blockType: 'image', media: first.id }], _status: 'published' })).json.doc!.id
    expect((await ask('PATCH', `/pages/${id}`, { layout: [{ blockType: 'image', media: second.id }], _status: 'published' })).status).toBe(200)
    const earlier = (await payload.findVersions({ collection: 'pages', where: { parent: { equals: id } }, sort: 'updatedAt', limit: 1 })).docs[0].id
    // The second one is on the page and cannot go. The first one can.
    expect([(await ask('DELETE', `/media/${second.id}`)).status, (await ask('DELETE', `/media/${first.id}`)).status]).toEqual([400, 200])

    const live = await ask('POST', `/pages/versions/${earlier}`)
    expect([live.status, live.says]).toEqual([400, expect.stringMatching(/layout\.0\.media: This field is required/)])
    // To read it, it may come back. The place of the picture is empty then, and nothing is published until there is one.
    expect((await ask('POST', `/pages/versions/${earlier}?draft=true`)).status).toBe(200)
    expect((await form(id))[0].media).toBeNull()
    expect((await ask('PATCH', `/pages/${id}`, { _status: 'published' })).status).toBe(400)
    expect((await ask('PATCH', `/pages/${id}`, { layout: [{ blockType: 'image', media: second.id }], _status: 'published' })).status).toBe(200)
  })

  it('the home page forgets it in the same way', async () => {
    const [stays, goes] = [await piece('Stays on home'), await piece('Goes from home')]
    await ask('POST', '/globals/home', { layout: [{ blockType: 'pieceSelection', pieces: [stays.id, goes.id] }] })
    await ask('DELETE', `/pieces/${goes.id}`)
    const home = async () => (await ask('GET', '/globals/home?depth=0')).json.layout
    const saved = await ask('POST', '/globals/home', { layout: await home() })
    expect([saved.status, saved.says]).toEqual([200, ''])
    expect(chosen(await home())).toEqual([stays.id])
  })
})
