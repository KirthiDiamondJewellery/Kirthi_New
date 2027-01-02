import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'

let payload: Payload
const users: Record<string, { id: number | string; role: string; collection: 'users' }> = {}
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const file = (name: string) => ({ data: png, mimetype: 'image/png', name, size: png.length })
const as = (role: string) => ({ user: users[role] as never, overrideAccess: false })

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const c of ['audit-log', 'redirects', 'pieces', 'pages', 'policies', 'boutiques', 'journal', 'bridal-stories', 'authors', 'media', 'documents', 'enquiries', 'users'] as const)
    await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true } })
  for (const role of ['owner', 'editor', 'contributor']) {
    const u = await payload.create({ collection: 'users', data: { email: `${role}@test.invalid`, password: 'test-password-1', role: role as never } })
    users[role] = { ...u, collection: 'users' } as never
  }
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('the first account', () => {
  it('is the owner, whatever was asked for', () => expect(users.owner.role).toBe('owner'))
})

describe('roles', () => {
  it('a visitor cannot read drafts', async () => {
    const draft = await payload.create({ collection: 'pieces', data: { name: 'Draft piece', _status: 'draft' } as never, draft: true })
    await expect(payload.findByID({ collection: 'pieces', id: draft.id, draft: true, overrideAccess: false })).rejects.toThrow()
  })
  it('a visitor cannot create an enquiry through the API, read enquiries or read the record of changes', async () => {
    const whole = { name: 'Anita', phone: '+91 98765 43210', message: 'A ring for my mother.' }
    await payload.create({ collection: 'enquiries', data: whole })
    await expect(payload.create({ collection: 'enquiries', data: whole, overrideAccess: false })).rejects.toThrow(/not allowed/)
    await expect(payload.find({ collection: 'enquiries', overrideAccess: false })).rejects.toThrow(/not allowed/)
    await expect(payload.find({ collection: 'audit-log', overrideAccess: false })).rejects.toThrow(/not allowed/)
  })
  it('a contributor can draft but not publish', async () => {
    const d = await payload.create({ collection: 'pieces', data: { name: 'By contributor', _status: 'draft' } as never, draft: true, ...as('contributor') })
    await expect(payload.update({ collection: 'pieces', id: d.id, data: { _status: 'published' } as never, ...as('contributor') })).rejects.toThrow()
    // The rights refuse it at the door. The rule itself says why, should a call of the site ever go past them.
    await expect(payload.update({ collection: 'pieces', id: d.id, data: { _status: 'published' } as never, ...as('contributor'), overrideAccess: true })).rejects.toThrow(/Contributors can save drafts/)
    expect((await payload.findByID({ collection: 'pieces', id: d.id }))._status).toBe('draft')
  })
  it('a contributor cannot delete, an editor can', async () => {
    const d = await payload.create({ collection: 'pieces', data: { name: 'To delete', _status: 'draft' } as never, draft: true })
    await expect(payload.delete({ collection: 'pieces', id: d.id, ...as('contributor') })).rejects.toThrow()
    await payload.delete({ collection: 'pieces', id: d.id, ...as('editor') })
  })
  it('only the owner manages users and reads the record of changes', async () => {
    await expect(payload.create({ collection: 'users', data: { email: 'n@test.invalid', password: 'test-password-1', role: 'editor' }, ...as('editor') })).rejects.toThrow(/not allowed/)
    await expect(payload.find({ collection: 'audit-log', ...as('editor') })).rejects.toThrow(/not allowed/)
    const log = await payload.find({ collection: 'audit-log', ...as('owner') })
    expect(log.totalDocs).toBeGreaterThan(0)
  })
  it('nobody can edit the record of changes', async () => {
    const log = await payload.find({ collection: 'audit-log', limit: 1 })
    await expect(payload.update({ collection: 'audit-log', id: log.docs[0].id, data: { action: 'x' }, ...as('owner') })).rejects.toThrow(/not allowed/)
  })
  it('an editor cannot make themselves the owner', async () => {
    const u = await payload.update({ collection: 'users', id: users.editor.id, data: { role: 'owner' }, ...as('editor') })
    expect(u.role).toBe('editor')
  })
})

describe('publishing rules', () => {
  it('blocks banned vocabulary and names the word', async () => {
    await expect(payload.create({ collection: 'pieces', data: { name: 'Ring', shortDescription: 'Ask our concierge', _status: 'published' } as never, ...as('editor') })).rejects.toThrow(/does not use “concierge”/)
  })
  it('says where the word stands, once for each word, and proposes the one to use', async () => {
    const said = (data: object) => payload.create({ collection: 'pieces', data: { name: 'Ring', _status: 'published', ...data } as never, ...as('editor') }).then(() => 'published', (e: Error) => e.message)
    const twice = await said({ shortDescription: 'Ask our concierge', care: 'Our concierge cleans it.', seo: { title: 'A private viewing' } })
    expect(twice).toContain('The house does not use “concierge”. It stands in: Short description; Care notes. Write instead: consultation, or bespoke consultation.')
    expect(twice).toContain('The house does not use “private viewing”. It stands in: Search and sharing, Title.')
    const { terms } = await payload.findGlobal({ slug: 'banned-vocabulary' })
    await payload.updateGlobal({ slug: 'banned-vocabulary', data: { terms: [{ term: 'Salon', useInstead: 'boutique' }, { term: 'exclusive' }] }, ...as('owner') })
    const own = await said({ shortDescription: 'An exclusive salon' })
    expect(own).toContain('“salon”. It stands in: Short description. Write instead: boutique.')
    expect(own).toMatch(/“exclusive”\. It stands in: Short description\.(?! Write)/)
    expect(await said({ name: 'With concierge', shortDescription: 'No longer refused' })).toBe('published')
    await payload.updateGlobal({ slug: 'banned-vocabulary', data: { terms } })
    await payload.delete({ collection: 'pieces', where: { name: { equals: 'With concierge' } } })
  })
  it('refuses at a piece, in a policy and in the settings what the rules on fair trade do not allow, and not in an article about it', async () => {
    const said = (made: Promise<unknown>) => made.then(() => 'kept', (e: Error) => e.message), body = 'Made-to-order pieces are not refundable.'
    const why = /“not refundable” stands in: (.+)\. The rules on fair trade do not allow this sentence\. Write what does apply\./
    expect((await said(payload.create({ collection: 'pieces', data: { name: 'Ring', customisable: body, _status: 'published' } as never, ...as('editor') }))).match(why)?.[1]).toBe('Made-to-order and customisable options')
    expect((await said(payload.create({ collection: 'policies', data: { title: 'Returns', summary: body, _status: 'published' } as never, ...as('editor') }))).match(why)?.[1]).toBe('Summary')
    expect((await said(payload.updateGlobal({ slug: 'facts', data: { orderTerms: body }, ...as('editor') }))).match(why)?.[1]).toBe('Terms for ready pieces')
    expect(await said(payload.create({ collection: 'policies', data: { title: 'Returns, not finished', summary: body, _status: 'draft' } as never, draft: true, ...as('editor') }))).toBe('kept')
    expect(await said(payload.create({ collection: 'pages', data: { title: 'What a shop may not write', introduction: body, _status: 'published' } as never, ...as('editor') }))).toBe('kept')
    // The words the house begins with are allowed themselves.
    expect(await said(payload.updateGlobal({ slug: 'facts', data: { gstPercent: 3 }, ...as('editor') }))).toBe('kept')
  })
  it('the words the list began with still count when somebody empties it', async () => {
    const { terms } = await payload.findGlobal({ slug: 'banned-vocabulary' })
    expect((await payload.updateGlobal({ slug: 'banned-vocabulary', data: { terms: [] }, ...as('owner') })).terms).toEqual([])
    await expect(payload.create({ collection: 'pieces', data: { name: 'Ring', shortDescription: 'Ask for a private consultation', _status: 'published' } as never, ...as('editor') })).rejects.toThrow(/does not use “private consultation”/)
    await payload.updateGlobal({ slug: 'banned-vocabulary', data: { terms } })
  })
  it('blocks a piece whose image has no alt text or provenance, then allows it once complete', async () => {
    const m = await payload.create({ collection: 'media', data: {}, file: file('ring.png') })
    expect(m.readyToPublish).toBe(false)
    const data = { name: 'Ring with image', images: [{ image: m.id }], _status: 'published' } as never
    await expect(payload.create({ collection: 'pieces', data, ...as('editor') })).rejects.toThrow(/Alt text is missing.*Provenance is not set/s)
    const done = await payload.update({ collection: 'media', id: m.id, data: { alt: 'A ring', provenance: 'original', source: 'Test studio', takenOn: '2026-01-01' } })
    expect(done.readyToPublish).toBe(true)
    const piece = await payload.create({ collection: 'pieces', data, ...as('editor') })
    expect(piece._status).toBe('published')
    await payload.delete({ collection: 'pieces', id: piece.id })
  })
  it('an AI-extended item needs its source original and the owner’s approval', async () => {
    const original = await payload.create({ collection: 'media', data: { alt: 'Bench', provenance: 'original', source: 'Studio', takenOn: '2026-01-01' }, file: file('bench.png') })
    const ai = await payload.create({ collection: 'media', data: { alt: 'Bench, wider', provenance: 'ai-extended', sourceOriginal: original.id, aiTool: 'Tool', aiNote: 'Extended the edges' }, file: file('bench-wide.png') })
    expect(ai.readyToPublish).toBe(false)
    const tried = await payload.update({ collection: 'media', id: ai.id, data: { approved: true, approvedBy: 'Editor', approvedOn: '2026-02-01' }, ...as('editor') })
    expect([tried.approved, tried.approvedBy ?? null]).toEqual([false, null])
    // The owner's tick alone is not enough: nobody can compare a picture with an original that is not named.
    const alone = await payload.create({ collection: 'media', data: { alt: 'Bench, wider still', provenance: 'ai-extended', aiTool: 'Tool', aiNote: 'Extended the edges', approved: true }, file: file('bench-alone.png'), ...as('owner') })
    expect(alone.readyToPublish).toBe(false)
    const approved = await payload.update({ collection: 'media', id: ai.id, data: { approved: true }, ...as('owner') })
    expect(approved.readyToPublish).toBe(true)
    await expect(payload.delete({ collection: 'media', id: original.id })).rejects.toThrow(/items made from it/)
  })
  it('a bridal story cannot be published without consent and its document', async () => {
    await expect(payload.create({ collection: 'bridal-stories', data: { title: 'A wedding', _status: 'published' } as never, ...as('editor') })).rejects.toThrow(/Consent to publish/)
  })
})

describe('addresses', () => {
  it('changing a published slug redirects the old address in one hop, twice over', async () => {
    const p = await payload.create({ collection: 'pieces', data: { name: 'First name', _status: 'published' } as never })
    expect(p.slug).toBe('first-name')
    await payload.update({ collection: 'pieces', id: p.id, data: { slug: 'second-name', _status: 'published' } as never })
    await payload.update({ collection: 'pieces', id: p.id, data: { slug: 'third-name', _status: 'published' } as never })
    const r = await payload.find({ collection: 'redirects', sort: 'from' })
    expect(r.docs.map((d) => [d.from, d.to])).toEqual([['/shop/first-name', '/shop/third-name'], ['/shop/second-name', '/shop/third-name']])
    await payload.delete({ collection: 'pieces', id: p.id })
  })
  it('refuses a redirect that would make a chain', async () => {
    await expect(payload.create({ collection: 'redirects', data: { from: '/a', to: '/shop/first-name' } })).rejects.toThrow(/chain/)
  })
})

describe('the Boutique', () => {
  it('has no pieces unless someone adds one: nothing is seeded', async () => {
    const res = await payload.find({ collection: 'pieces', where: { _status: { equals: 'published' } } })
    expect(res.totalDocs).toBe(0)
  })
})
