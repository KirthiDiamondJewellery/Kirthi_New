import { renderToStaticMarkup } from 'react-dom/server'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Dashboard } from '@/components/admin/Dashboard'
import config from '@/payload.config'

let payload: Payload
const users: Record<string, { id: number; role: string; collection: 'users' }> = {}
const as = (role: string) => ({ user: users[role] as never, overrideAccess: false })
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const scan = (name: string) => ({ data: png, mimetype: 'image/png', name, size: png.length })
const quote = (text: string, extra: Record<string, unknown> = {}) => payload.create({ collection: 'testimonials', data: { kind: 'testimonial', source: 'A client', text, ...extra } as never })
const pageWith = (id: number, slug: string) => ({ title: slug, slug, layout: [{ blockType: 'testimonial', testimonial: id }], _status: 'published' }) as never

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const role of ['owner', 'editor', 'contributor'])
    users[role] = { ...(await payload.create({ collection: 'users', data: { email: `${role}@test.invalid`, password: 'test-password-1', role: role as never } })), collection: 'users' } as never
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('customers’ names and numbers', () => {
  let id: number
  beforeAll(async () => { id = (await payload.create({ collection: 'enquiries', data: { name: 'Anita Test', phone: '+919000000001', message: 'A ring.', status: 'new' } })).id })

  it('are read by the owner and editors, never by a contributor or a visitor', async () => {
    expect((await payload.find({ collection: 'enquiries', ...as('owner') })).totalDocs).toBe(1)
    expect((await payload.find({ collection: 'enquiries', ...as('editor') })).totalDocs).toBe(1)
    await expect(payload.find({ collection: 'enquiries', ...as('contributor') })).rejects.toThrow()
    await expect(payload.find({ collection: 'enquiries', overrideAccess: false })).rejects.toThrow()
  })
  it('do not stand on a contributor’s first screen', async () => {
    const seen = async (role: string) => renderToStaticMarkup(await Dashboard({ payload, user: { role } as never }))
    expect(await seen('editor')).toContain('Anita Test')
    expect(await seen('contributor')).not.toContain('Anita Test')
    expect(await seen('contributor')).not.toMatch(/enquir/i)
  })
  it('stay as they were sent: staff write beside them, not over them', async () => {
    const d = await payload.update({ collection: 'enquiries', id, data: { name: 'Changed', phone: '1', message: 'Changed', notes: 'Called on Monday.', status: 'in-hand' }, ...as('editor') })
    expect(d).toMatchObject({ name: 'Anita Test', phone: '+919000000001', message: 'A ring.', notes: 'Called on Monday.', status: 'in-hand' })
  })
  it('are marked on the first screen when the site is not sure that a person wrote', async () => {
    await payload.create({ collection: 'enquiries', data: { name: 'Bina Test', phone: '+919000000003', status: 'new' } })
    await payload.create({ collection: 'enquiries', data: { name: 'Robot', phone: '+919000000002', doubt: 'A field that people cannot see was filled in.', status: 'new' } })
    const html = renderToStaticMarkup(await Dashboard({ payload, user: { role: 'owner' } as never }))
    expect(html).toMatch(/New enquiries <b>1<\/b>/)
    expect(html).not.toContain('Robot')
    expect(html).toMatch(/1 more may not be from a person/)
  })
})

describe('consent forms', () => {
  it('are for the owner and editors; a contributor sees certificates only', async () => {
    await payload.create({ collection: 'documents', data: { title: 'Consent of a bride', kind: 'Consent' }, file: scan('consent.png') })
    await payload.create({ collection: 'documents', data: { title: 'Not sorted yet' }, file: scan('unsorted.png') })
    await payload.create({ collection: 'documents', data: { title: 'A report', kind: 'Certificate' }, file: scan('report.png') })
    expect((await payload.find({ collection: 'documents', ...as('editor') })).totalDocs).toBe(3)
    expect((await payload.find({ collection: 'documents', ...as('contributor') })).docs.map((d) => d.title)).toEqual(['A report'])
    await expect(payload.find({ collection: 'documents', overrideAccess: false })).rejects.toThrow()
    await expect(payload.create({ collection: 'documents', data: { title: 'A form', kind: 'Consent' }, file: scan('form.png'), ...as('contributor') })).rejects.toThrow(/Contributors can add certificates/)
    expect((await payload.create({ collection: 'documents', data: { title: 'Second report', kind: 'Certificate' }, file: scan('second.png'), ...as('contributor') })).title).toBe('Second report')
  })
})

describe('a testimonial', () => {
  it('is given to nobody outside the house until the person has agreed', async () => {
    const silent = await quote('Said, but not for the public.')
    const agreed = await quote('Said, and may be quoted.', { consentConfirmed: true })
    const press = await quote('Printed in a paper.', { kind: 'press', source: 'A newspaper', link: 'https://paper.test/article' })
    const seen = (await payload.find({ collection: 'testimonials', overrideAccess: false })).docs.map((d) => d.id)
    expect(seen).toEqual(expect.arrayContaining([agreed.id, press.id]))
    expect(seen).not.toContain(silent.id)
    expect((await payload.find({ collection: 'testimonials', ...as('contributor') })).totalDocs).toBe(3)
  })
  it('keeps a page from being published, in plain words, until the person has agreed', async () => {
    const silent = await quote('Not agreed.')
    await expect(payload.create({ collection: 'pages', data: pageWith(silent.id, 'quote-a') })).rejects.toThrow(/“A client” has not agreed to be quoted/)
    await payload.update({ collection: 'testimonials', id: silent.id, data: { consentConfirmed: true } })
    expect((await payload.create({ collection: 'pages', data: pageWith(silent.id, 'quote-a') }))._status).toBe('published')
  })
  it('a press mention needs the address where it was printed instead', async () => {
    const press = await quote('Printed somewhere.', { kind: 'press', source: 'A newspaper' })
    await expect(payload.create({ collection: 'pages', data: pageWith(press.id, 'press-a') })).rejects.toThrow(/“A newspaper” needs a link to where it was printed/)
  })
  it('withdrawn later, it is no longer drawn, even on a page already published', async () => {
    const { maySpeak } = await import('@/lib/testimonials')
    const t = await quote('Agreed once.', { consentConfirmed: true })
    expect(maySpeak(t)).toBe(true)
    expect(maySpeak(await payload.update({ collection: 'testimonials', id: t.id, data: { consentConfirmed: false } }))).toBe(false)
  })
})
