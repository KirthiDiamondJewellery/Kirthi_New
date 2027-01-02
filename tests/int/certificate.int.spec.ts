import { getPayload, handleEndpoints, type Payload, type SanitizedConfig } from 'payload'
import type { ReactNode } from 'react'
import { prerenderToNodeStream } from 'react-dom/static'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import configPromise from '@/payload.config'
import { paper } from '../paper'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
const { default: PiecePage } = await import('@/app/(frontend)/shop/[slug]/page'), { default: AnyPage } = await import('@/app/(frontend)/[...slug]/page')

/** The door through which a visitor opens the file of a certificate: only while a tick says so, and only while something on the site names it. */
let payload: Payload, config: SanitizedConfig, n = 0
const who = {} as Record<'owner' | 'editor' | 'contributor', Record<string, string>>, PASSWORD = 'a long enough pass phrase'
const call = (path: string, init: RequestInit = {}) => handleEndpoints({ config, request: new Request(`http://localhost${path}`, init) })
const send = async (path: string, body: object, as: Record<string, string>, method = 'PATCH') => call(path, { method, headers: { 'content-type': 'application/json', ...as }, body: JSON.stringify(body) })
const make = (data: object = {}) => payload.create({ collection: 'documents', data: { kind: 'Certificate', title: 'For our records', ...data } as never, file: { data: paper(`certificate ${++n}`), mimetype: 'application/pdf', name: `somebody-${n}.pdf`, size: 1 } })
const open = async (id: number | string, as: Record<string, string> = {}) => call(`/api/documents/${id}/certificate`, { headers: as })
const at = async (id: number | string) => (await open(id)).status
const draw = async (node: Promise<ReactNode>) => { let html = ''; for await (const part of (await prerenderToNodeStream(await node)).prelude) html += part; return html.replaceAll('<!-- -->', '') }
const params = (slug: string) => ({ params: Promise.resolve({ slug }) })

beforeAll(async () => {
  config = await configPromise; payload = await getPayload({ config })
  await payload.delete({ collection: 'users', where: { id: { exists: true } }, context: { internal: true } })
  for (const role of ['owner', 'editor', 'contributor'] as const) {
    await payload.create({ collection: 'users', data: { email: `${role}@paper.invalid`, name: role, password: PASSWORD, role } })
    who[role] = { Authorization: `JWT ${(await payload.login({ collection: 'users', data: { email: `${role}@paper.invalid`, password: PASSWORD } })).token}` }
  }
}, 120_000)
beforeEach(async () => { for (const c of ['audit-log', 'pieces', 'pages', 'journal', 'bridal-stories', 'case-studies', 'documents'] as const) await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true } }) })
afterAll(async () => { await payload.db.destroy?.() })

describe('a visitor opens a certificate', () => {
  it('that a piece on the site names, while the tick stands, and gets neither its name nor a copy that stays', async () => {
    const doc = await make({ visitorsMayOpen: true })
    expect(await at(doc.id), 'nothing names it').toBe(404)
    const piece = await payload.create({ collection: 'pieces', data: { name: 'Ring', certificateFile: doc.id, _status: 'draft' } as never, draft: true })
    expect(await at(doc.id), 'only a draft names it').toBe(404)
    await payload.update({ collection: 'pieces', id: piece.id, data: { _status: 'published' } })
    const given = await open(doc.id)
    expect([given.status, Buffer.from(await given.arrayBuffer()).toString().includes('% certificate ')]).toEqual([200, true])
    expect(Object.fromEntries(['content-type', 'content-disposition', 'cache-control', 'x-robots-tag', 'x-content-type-options', 'etag'].map((h) => [h, given.headers.get(h)]))).toEqual({
      'content-type': 'application/pdf', 'content-disposition': 'inline; filename="certificate.pdf"', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'x-content-type-options': 'nosniff', etag: null })
    expect(JSON.stringify([...given.headers])).not.toMatch(/somebody|records/)
    const html = await draw(PiecePage(params(piece.slug!)))
    expect(html).toMatch(new RegExp(`<h2 class="sec">Certificate</h2><p class="checks"><a href="/api/documents/${doc.id}/certificate">Open the certificate \\(PDF, 1\u00a0KB\\)</a></p>`)); expect(html).not.toMatch(/somebody-|records/)

    await payload.update({ collection: 'documents', id: doc.id, data: { visitorsMayOpen: false } })
    expect(await at(doc.id), 'without the tick').toBe(404); expect(await draw(PiecePage(params(piece.slug!)))).not.toMatch(/certificate/i)
    await payload.update({ collection: 'documents', id: doc.id, data: { visitorsMayOpen: true } })
    await payload.update({ collection: 'pieces', id: piece.id, data: { _status: 'draft' } })
    expect(await at(doc.id), 'the piece was taken off the site').toBe(404)
    await payload.update({ collection: 'pieces', id: piece.id, data: { _status: 'published' } })
    expect(await at(doc.id)).toBe(200)
    await payload.update({ collection: 'pieces', id: piece.id, data: { deletedAt: new Date().toISOString() } })
    expect(await at(doc.id), 'the piece lies in the trash').toBe(404)
  })
  it('that a panel on a page names, unless the section is hidden', async () => {
    const doc = await make({ visitorsMayOpen: true }), other = await make({ visitorsMayOpen: true })
    const panel = { blockType: 'certificate', heading: 'The report', file: doc.id }, page = await payload.create({ collection: 'pages', data: { title: 'Reports', layout: [panel], _status: 'published' } as never })
    expect([await at(doc.id), await at(other.id)]).toEqual([200, 404])
    expect(await draw(AnyPage({ params: Promise.resolve({ slug: [page.slug!] }) }))).toContain(`href="/api/documents/${doc.id}/certificate"`)
    await payload.update({ collection: 'pages', id: page.id, data: { layout: [{ ...panel, hidden: true }] } as never })
    expect(await at(doc.id)).toBe(404)
    await payload.updateGlobal({ slug: 'home', data: { layout: [panel] } as never })
    expect(await at(doc.id), 'on the home page').toBe(200)
    await payload.updateGlobal({ slug: 'home', data: { layout: [] } as never })
  })
  it('and never a paper of another kind, whatever stands in the table', async () => {
    const doc = await make({ visitorsMayOpen: true })
    await payload.create({ collection: 'pieces', data: { name: 'Ring', certificateFile: doc.id, _status: 'published' } as never })
    for (const kind of ['Consent', 'Other', null]) { await payload.db.updateOne({ collection: 'documents', id: doc.id, data: { kind, visitorsMayOpen: true } }); expect(await at(doc.id), String(kind)).toBe(404) }
    for (const odd of ['0', '999999999', '99999999999999999999', 'x', '1%20or%201', `${doc.id}.5`]) expect(await at(odd), odd).toBe(404)
  })
  it('and never the paper in which a client agreed, though somebody has since called it a certificate', async () => {
    const doc = await make()
    await payload.create({ collection: 'pieces', data: { name: 'Ring', certificateFile: doc.id, _status: 'published' } as never })
    await payload.update({ collection: 'documents', id: doc.id, data: { kind: 'Consent' } })
    const tick = () => send(`/api/documents/${doc.id}`, { kind: 'Certificate', visitorsMayOpen: true }, who.editor)
    for (const collection of ['bridal-stories', 'case-studies'] as const) {
      const entry = await payload.create({ collection, draft: true, data: { title: 'Two people', consent: { document: doc.id }, _status: 'draft' } as never })
      const no = await tick(); expect([no.status, await no.text()]).toEqual([400, expect.stringContaining('In this paper a client has agreed to something')])
      await payload.db.updateOne({ collection: 'documents', id: doc.id, data: { kind: 'Certificate', visitorsMayOpen: true } })
      expect(await at(doc.id), collection).toBe(404)
      await payload.update({ collection, id: entry.id, data: { deletedAt: new Date().toISOString() } as never }); expect(await at(doc.id), 'in the trash').toBe(404)
      await payload.delete({ collection, id: entry.id, trash: true, context: { internal: true } })
      expect(await at(doc.id), 'no longer named by anybody').toBe(200)
      await payload.db.updateOne({ collection: 'documents', id: doc.id, data: { kind: 'Consent', visitorsMayOpen: false } })
    }
    const face = await payload.db.create({ collection: 'media', data: { filename: 'face.png', mimeType: 'image/png', consentPaper: doc.id } })
    expect((await tick()).status, 'somebody in a photograph').toBe(400)
    await payload.db.updateOne({ collection: 'documents', id: doc.id, data: { kind: 'Certificate', visitorsMayOpen: true } }); expect(await at(doc.id)).toBe(404)
    await payload.db.deleteOne({ collection: 'media', where: { id: { equals: face.id } } }); expect((await tick()).status).toBe(200)
  })
  it('who reads over there what there is, and in words when it is nothing', async () => {
    const none = await open(1)
    expect([none.headers.get('content-type'), none.headers.get('x-robots-tag'), none.headers.get('cache-control')]).toEqual(['text/html; charset=utf-8', 'noindex, nofollow', 'private, no-store'])
    expect(await none.text()).toContain('This certificate cannot be opened here.')
  })
})

describe('the tick', () => {
  it('is for the owner and editors, falls with the kind, and does not stand for a file that a contributor put in its place', async () => {
    const doc = await make(), said = async () => (await payload.findByID({ collection: 'documents', id: doc.id })).visitorsMayOpen
    expect(await said()).toBe(false)
    expect((await send(`/api/documents/${doc.id}`, { visitorsMayOpen: true }, who.contributor)).status).toBe(200); expect(await said()).toBe(false)
    await send(`/api/documents/${doc.id}`, { visitorsMayOpen: true }, who.editor); expect(await said()).toBe(true)
    await send(`/api/documents/${doc.id}`, { title: 'Another name' }, who.contributor); expect(await said(), 'its name is not its file').toBe(true)
    const form = new FormData(); form.append('_payload', JSON.stringify({ kind: 'Certificate' })); form.append('file', new Blob([new Uint8Array(paper('another'))], { type: 'application/pdf' }), 'another.pdf')
    expect((await call(`/api/documents/${doc.id}`, { method: 'PATCH', headers: who.contributor, body: form })).status).toBe(200)
    expect(await said(), 'another file').toBe(false)
    await send(`/api/documents/${doc.id}`, { visitorsMayOpen: true }, who.owner); expect(await said()).toBe(true)
    await send(`/api/documents/${doc.id}`, { kind: 'Other' }, who.owner); expect(await said(), 'another kind').toBe(false)
    await send(`/api/documents/${doc.id}`, { kind: 'Certificate' }, who.owner); expect(await said(), 'back again').toBe(false)
    expect(((await (await send('/api/documents', {}, who.contributor, 'POST')).json()) as object)).toBeTruthy()
  })
})
