import { getPayload, type Payload } from 'payload'
import { createElement } from 'react'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Piece } from '@/lib/orders/contract'
import config from '@/payload.config'
import { aHouse, draw, each, loose, TRIAL, words } from '../draw'
import { aPiece, days, NOW, orderFor } from '../shop'

/** What the site says about the house as a seller: its own page, the foot of every page, the lists and the file for machine readers (13.8, 13.9, 16.3, 22.8). */
vi.mock('next/cache', () => ({ revalidatePath: () => {}, refresh: () => {} }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
let payload: Payload, house: Awaited<ReturnType<typeof aHouse>>
const OFFICER = { name: 'Test Officer', title: 'Officer for complaints', phone: '+91 98000 00003', email: 'help@test.invalid', landline: null, nodalOfficer: null }
const set = (slug: 'selling' | 'site-settings' | 'navigation', data: object) => payload.updateGlobal({ slug, data: data as never, context: { internal: true } })
const text = (s: string) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'text', text: s, format: 0, style: '', mode: 'normal', detail: 0, version: 1 }] }] } })
const page = async () => { const { default: Page } = await import('@/app/(frontend)/who-you-buy-from/page'); return Page().then((x) => draw(x), (e) => { if (!e?.digest) throw e; return e.digest as string }) }
const foot = async () => { const { Footer } = await import('@/components/Chrome'), html = await draw(createElement(Footer)); return [...html.matchAll(/<li><a[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a><\/li>/g)].map((m) => `${m[2]} ${m[1]}`) }
const llms = async () => { const { GET } = await import('@/app/(frontend)/llms.txt/route'); return (await GET()).text() }
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  payload = await getPayload({ config: await config }); house = await aHouse(payload); await set('navigation', { footer: [] })
}, 120_000)
beforeEach(() => { for (const [k, v] of Object.entries(TRIAL)) vi.stubEnv(k, v) })
afterAll(async () => { vi.useRealTimers(); vi.unstubAllEnvs(); await payload.db.destroy?.() })

describe('who you buy from', () => {
  it('there is no such page, and nothing leads to it, until the legal name and the person for complaints are entered', async () => {
    await set('site-settings', { complaints: { ...OFFICER, email: null } })
    expect([await page(), await foot()]).toEqual([expect.stringContaining('404'), []])
    await set('site-settings', { complaints: OFFICER }); await set('selling', { legalName: null })
    expect([await page(), await foot()]).toEqual([expect.stringContaining('404'), ['Complaints /complaints']])
    await set('selling', { legalName: 'Test House LLP' })
    expect(each(await page(), 'h1')).toEqual(['Who you buy from'])
  })
  it('names whoever sells, where he is, how to reach him, and who takes the payment', async () => {
    await set('selling', { on: true, businessForm: 'llp', companyNumber: 'AAA-0001', headOffice: 'A street\nKochi 682001', gstin: '32ABCDE1234F1Z5', bisNumber: 'HM/C 0001', customerEmail: 'orders@test.invalid', mobile: '+91 98000 00004', landline: '0484 4000005', helplineSince: null })
    const html = await page(), all = words(html), rows = Object.fromEntries([...html.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map((m) => [words(m[1]), words(m[2])]))
    expect(rows).toEqual({
      'Legal name': 'Test House LLP', 'Form of business': 'LLP', 'Company number': 'AAA-0001', 'Head office': 'A street, Kochi 682001', Boutiques: 'Test House Kochi A street, Kochi +91 98000 00001 Test House Calicut A street, Calicut +91 98000 00002',
      GSTIN: '32ABCDE1234F1Z5', 'Hallmarking registration': 'HM/C 0001', 'E-mail': 'orders@test.invalid', Mobile: '+91 98000 00004', Landline: '0484 4000005', 'Complaints and personal data': 'Test Officer, Officer for complaints +91 98000 00003 help@test.invalid',
      Payment: 'Razorpay Payments Private Limited, 1st Floor, SJR Cyber, 22 Laskar Hosur Road, Adugodi, Bengaluru 560030, razorpay.com/support', 'National Consumer Helpline': '1915',
    })
    for (const link of ['href="/kochi"', 'href="/calicut"', 'href="mailto:orders@test.invalid"', 'href="tel:+919800000004"', 'href="/complaints"']) expect(html).toContain(link)
    expect([loose(html), all.includes('Yearly check')]).toEqual([[], false])
  })
  it('leaves out what is not entered or does not hold, and adds what only some have', async () => {
    await set('selling', { on: false, businessForm: 'partnership', companyNumber: 'AAA-0001', gstin: null, bisNumber: null, customerEmail: null, mobile: null, landline: null, helplineSince: days(-30) })
    await set('site-settings', { complaints: { ...OFFICER, landline: '0484 4000006', nodalOfficer: 'Test Nodal' } })
    const all = words(await page())
    for (const no of ['Company number', 'GSTIN', 'Hallmarking registration', 'Mobile', 'Landline', 'Razorpay']) expect(all, no).not.toContain(no)
    for (const yes of ['E-mail house@test.invalid', '+91 98000 00003 0484 4000006 help@test.invalid', 'Nodal officer Test Nodal', 'National Consumer Helpline 1915. We have been a partner of the helpline since 26 November 2026.']) expect(all).toContain(yes)
    await set('selling', { on: true, businessForm: 'llp' }); await set('site-settings', { complaints: OFFICER })
  })
  it('shows the signed yearly check as long as it is valid', async () => {
    const signed = { checkFrom: '2026-11-02T06:30:00.000Z', checkTo: '2026-11-05T06:30:00.000Z', checkFixed: '2026-11-20T06:30:00.000Z', checkedBy: 'Somebody Else', signedBy: 'The Owner', signedOn: '2026-11-25T06:30:00.000Z' }
    await set('selling', signed)
    const html = await page()
    expect(each(html, 'h2')).toEqual(['Yearly check']); expect(html).toContain('id="check"')
    expect(words(html)).toMatch(/We checked \S+ from 2 November 2026 to 5 November 2026 against the Guidelines for Prevention and Regulation of Dark Patterns, 2023, from the piece page to payment, returns, complaints and consent\. All points found were put right by 20 November 2026\. To the best of our knowledge the site is free from dark patterns\. Checked by Somebody Else\. Signed The Owner, 25 November 2026\. Valid until 25 November 2027\./)
    expect(await foot()).toContain('Yearly check /who-you-buy-from#check')
    await set('selling', { signedOn: '2025-12-20T06:30:00.000Z' })
    expect([words(await page()).includes('Yearly check'), (await foot()).join().includes('Yearly check')]).toEqual([false, false])
    await set('selling', { signedOn: null })
    expect(words(await page())).not.toContain('Yearly check')
  })
})

describe('the foot of every page', () => {
  it('has a row that is made from what exists, and names nothing twice', async () => {
    const make = (title: string, _status = 'published') => house.make('policies', { title, body: text('What applies.'), _status })
    const [returns, privacy, access, terms] = [await make('Returns and cancelling'), await make('Privacy'), await make('Accessibility'), await make('Terms', 'draft')]
    await set('selling', { returnsPage: returns, privacyPage: privacy, accessPage: access, termsPage: terms, signedOn: '2026-11-25T06:30:00.000Z' })
    const row = ['Who you buy from /who-you-buy-from', 'Complaints /complaints', 'Returns and cancelling /returns-and-cancelling', 'Privacy /privacy', 'Accessibility /accessibility', 'Yearly check /who-you-buy-from#check']
    expect(await foot()).toEqual(row)
    await set('navigation', { footer: [{ label: 'Contact', link: '/contact' }, { label: 'Your data', link: '/privacy' }] })
    expect(await foot()).toEqual(['Contact /contact', 'Your data /privacy', ...row.filter((p) => !p.startsWith('Privacy'))])
  })
})

describe('the form for a request', () => {
  it('says under its button what happens with the data, and where more about it stands', async () => {
    const { EnquiryForm } = await import('@/components/EnquiryForm'), at = async (inSheet?: boolean) => draw(await EnquiryForm({ page: '/contact', context: 'Request', inSheet })), html = await at()
    const after = words(html.slice(html.indexOf('Send request')))
    expect(after).toMatch(/^Send request We use your name, number and message only to answer you\. Test House LLP, A street, Kochi 682001, keeps them for 13 months\. How we handle your data, and how to have it deleted: Privacy\./)
    expect(html).toContain('<a href="/privacy">Privacy</a>'); expect(words(await at(true))).toContain('keeps them for 13 months')
    await set('selling', { privacyPage: null, legalName: null, headOffice: null, enquiryMonths: 24 })
    const bare = words(await at())
    expect(bare).toMatch(/only to answer you\. [^.(,]+ keeps them for 24 months\./); expect(bare).not.toContain('How we handle your data')
    // Nothing is promised before the house has said it.
    await set('selling', { enquiryMonths: null }); expect(words(await at())).not.toContain('only to answer you')
    await set('selling', { legalName: 'Test House LLP', headOffice: 'A street\nKochi 682001', enquiryMonths: 13 })
  })
})

describe('the lists', () => {
  const aRing = async (x: Partial<Piece> & { slug: string }) => { const { id: _, ...ring } = aPiece({ liesAt: house.kochi, ...x }); return (await house.make('pieces', ring)) as number }
  const list = async () => { const { BoutiqueList } = await import('@/components/Lists'); return draw(await BoutiqueList({ page: 1 })) }
  it('a sold piece says so in every list, a held one does not', async () => {
    const [sold, held] = [await aRing({ slug: 'sold-ring', name: 'Sold ring', reference: 'S-1', huid: 'SOLD01' }), await aRing({ slug: 'held-ring', name: 'Held ring', reference: 'S-2', huid: 'HELD01' })]
    await aRing({ slug: 'free-ring', name: 'Free ring', reference: 'S-3', huid: 'FREE01' })
    const lock = (piece: number, x: object) => payload.create({ collection: 'orders', data: orderFor(piece, { mode: 'test', ...x }) as never })
    await lock(sold, { state: 'delivered', number: 'TEST2627-5001', holdsPiece: `test-${sold}`, amount: 100, paidAmount: 100, paymentId: 'pay_made_up', paidAt: NOW.toISOString() }); await lock(held, { state: 'awaiting', holdsPiece: `test-${held}` })
    const tiles = [...(await list()).matchAll(/<a class="tile"[\s\S]*?<\/a>/g)].map((m) => words(m[0])).sort()
    expect(tiles).toEqual(['Free ring Ref. S-3, available', 'Held ring Ref. S-2, available', 'Sold ring Ref. S-1, sold'])
  })
  it('speak of buying online only while the site can do that', async () => {
    expect(words(await list())).toContain('3 pieces. Buy online, or ask us about any piece.')
    const { generateMetadata } = await import('@/app/(frontend)/shop/page'), said = async () => [words(await list()), JSON.stringify(await generateMetadata()), await llms()].join('\n')
    expect(await said()).toContain('with their prices')
    vi.stubEnv('RAZORPAY_KEY_ID', '')
    const closed = await said()
    expect(closed).toContain('3 pieces. Ask us about any piece.'); expect(closed).toContain('with their prices'); expect(closed).not.toMatch(/\bbuy (online|it)|to buy\b/i)
  })
  it('machine readers find the pages about the seller, and hear of no hold', async () => {
    const file = await llms()
    expect(file).toMatch(/^- \[Who you buy from\]\(\S+\/who-you-buy-from\): /m); expect(file).toMatch(/^- \[Complaints\]\(\S+\/complaints\): /m); expect(file).not.toMatch(/\bheld (for|until)|on hold|being bought/i)
    await set('site-settings', { complaints: { ...OFFICER, phone: null } })
    expect(await llms()).not.toMatch(/who-you-buy-from|\/complaints/)
    await set('site-settings', { complaints: OFFICER })
  })
})
