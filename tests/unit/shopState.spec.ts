import { describe, expect, it } from 'vitest'
import { TERMS } from '@/lib/orders/texts'
import type { Boutique, Selling } from '@/lib/orders/contract'
import { formOf, keysOf, mailServer, missing, place, SELLER_PAGES } from '@/lib/selling'
import { aBoutique, aSelling, KOCHI } from '../shop'

/** Whether anything can be bought: the keys, the place where the site runs, and all that a buyer has to be told first. */
const key = (kind: string) => ({ RAZORPAY_KEY_ID: `${kind}made_up`, RAZORPAY_KEY_SECRET: 'made-up-secret', RAZORPAY_WEBHOOK_SECRET: 'made-up-webhook' })
const MAIL = { SMTP_HOST: 'smtp.test.invalid', SMTP_USER: 'house', SMTP_FROM: 'house@test.invalid' }
const REAL = { VERCEL_ENV: 'production', ...key('rzp_live_'), ...MAIL, CRON_SECRET: 'c'.repeat(16) }
const now = new Date('2026-12-26T06:30:00.000Z')

describe('trial or real', () => {
  it('real keys count on the real site only, keys for trials everywhere else, and never without all three', () => {
    const at: Record<string, string> = {}
    for (const VERCEL_ENV of ['production', 'preview', 'development', undefined]) for (const kind of ['rzp_live_', 'rzp_test_', 'odd_', '']) {
      const all = kind ? key(kind) : {}
      at[`${kind || 'none'} on ${VERCEL_ENV ?? 'this machine'}`] = String(place({ VERCEL_ENV, ...all }))
      for (const gone of Object.keys(all)) for (const empty of [undefined, '', ' ']) expect([gone, place({ VERCEL_ENV, ...all, [gone]: empty })]).toEqual([gone, null])
    }
    expect(Object.fromEntries(Object.entries(at).filter(([, v]) => v !== 'null'))).toEqual({ 'rzp_live_ on production': 'live', 'rzp_test_ on preview': 'test', 'rzp_test_ on development': 'test', 'rzp_test_ on this machine': 'test' })
  })
  it('only a trial may speak to a stand-in in place of Razorpay', () => {
    const api = (env: object) => keysOf({ ...env, RAZORPAY_API: 'http://127.0.0.1:9' })?.api
    expect([api(key('rzp_test_')), api(REAL), api({}), keysOf(key('rzp_test_'))?.api]).toEqual(['http://127.0.0.1:9', 'https://api.razorpay.com', undefined, 'https://api.razorpay.com'])
    expect(keysOf(REAL)).toEqual({ id: 'rzp_live_made_up', secret: 'made-up-secret', webhook: 'made-up-webhook', api: 'https://api.razorpay.com' })
  })
})

/** Everything is there. */
const s = (x: Partial<Selling> = {}) => aSelling({
  on: false, businessForm: 'proprietorship', headOffice: 'A street, a town', gstin: '32ABCDE1234F1Z5', mobile: '+91 98000 00001', landline: '+91 484 2000000', helplineSince: '2026-12-01T06:30:00.000Z', mailProvenAt: '2026-12-20T06:30:00.000Z', mailProvenFor: mailServer(REAL),
  checkFrom: '2026-12-01T06:30:00.000Z', checkTo: '2026-12-02T06:30:00.000Z', checkFixed: '2026-12-03T06:30:00.000Z', signedOn: '2026-12-04T06:30:00.000Z', checkedBy: 'Somebody', signedBy: 'The owner', ...x,
})
const person = { name: 'Somebody', title: 'Officer', phone: '+91 98000 00002', email: 'help@test.invalid' }
type Asked = Parameters<typeof missing>[0]
const look = (x: Partial<Omit<Asked, 's' | 'house'>> & { s?: Partial<Selling>; house?: object } = {}) =>
  missing({ facts: { id: 1 } as Asked['facts'], env: REAL, pages: Object.fromEntries(SELLER_PAGES.map((p) => [p.field, true])), boutiques: [KOCHI], now, ...x, s: s(x.s), house: { id: 1, name: 'Test House', email: 'house@test.invalid', complaints: person, ...x.house } as Asked['house'] })
const lacks = (x: Parameters<typeof look>[0]) => look(x).missing

describe('what has to be there before the shop opens', () => {
  it('nothing more, once all of it is', () => expect(look()).toEqual({ missing: [], warnings: [] }))
  it('at the beginning everything is named, in the order of the page', () => {
    expect(missing({ s: aSelling({ on: false, legalName: null, enquiryMonths: null, courierName: null, courierContract: null, courierLimit: null, courierInsurer: null }), house: { id: 1, name: 'Test House' } as Asked['house'], facts: { id: 1 } as Asked['facts'], env: {}, pages: {}, boutiques: [], now })).toEqual({
      missing: [
        'Razorpay’s three keys are not set. They are entered at the host, not here.', 'The legal name is missing.', 'The form of business is missing.', 'The address of the head office is missing.', 'The GSTIN is missing.', 'The mobile number for customers is missing.', 'The e-mail for customers is missing.',
        'Nobody is named for complaints: name, designation, phone and e-mail. They are entered in the site settings.',
        'This page is not published yet: Returns and cancelling.', 'This page is not published yet: Delivery.', 'This page is not published yet: Prices and payment.', 'This page is not published yet: Privacy.', 'This page is not published yet: Terms.',
        'There is no boutique with an address, a phone number and opening hours.', 'It is not entered how many months an enquiry is kept. The box stands under “Rarely changed”.', 'The yearly check is not signed, or older than a year.', 'The site cannot send mail. The mail server is entered at the host, not here.', 'The timer is not set (CRON_SECRET).',
      ],
      warnings: [
        'No contract with an insured courier is entered. Pieces can only be collected.', 'The landline for customers is missing. The rules name one.', 'The house is not entered as a partner of the National Consumer Helpline. This is a duty from 1 January 2027.', 'The page Accessibility is not published.',
      ],
    })
  })
  it('keys of the wrong kind are named as what they are', () => {
    const says = (env: object) => lacks({ env: { ...REAL, ...env } })
    expect(says(key('rzp_test_'))).toEqual(['The site has keys for trials. A trial payment would look like a real one.'])
    expect(says({ VERCEL_ENV: 'preview' })).toEqual(['These are the real keys. They work on the real site only.'])
    expect(says({ RAZORPAY_WEBHOOK_SECRET: '' })).toEqual(['Razorpay’s three keys are not set. They are entered at the host, not here.'])
    expect(says(key('odd_'))).toEqual(['The key ID is not one of Razorpay’s: that begins with rzp_live_. It is entered at the host, not here.'])
    // In a trial the keys are right.
    expect(lacks({ env: { ...REAL, VERCEL_ENV: undefined, ...key('rzp_test_') } })).toEqual([])
  })
  it('a company has a number and an officer more', () => {
    const says = (businessForm: Selling['businessForm'], more: object = {}, complaints = {}) => lacks({ s: { businessForm, ...more }, house: { complaints: { ...person, ...complaints } } })
    const number = 'The company number is missing.', officer = 'The nodal officer is missing. The name is entered in the site settings, beside who answers complaints.'
    expect([says('proprietorship'), says('partnership'), says('llp'), says('company')]).toEqual([[], [], [number], [number, officer]])
    expect([says('llp', { companyNumber: 'AAA-1' }), says('company', { companyNumber: 'U1' }, { nodalOfficer: 'Somebody' })]).toEqual([[], []])
    expect([formOf('llp'), formOf('company'), formOf(null)]).toEqual(['LLP', 'Private limited company', null])
  })
  it('each of the four things about the person for complaints is needed, and a name of spaces is none', () => {
    for (const what of ['name', 'title', 'phone', 'email']) expect([what, lacks({ house: { complaints: { ...person, [what]: ' ' } } })]).toEqual([what, [expect.stringMatching(/^Nobody is named for complaints/)]])
    expect(lacks({ s: { legalName: ' ' } })).toEqual(['The legal name is missing.'])
    expect(lacks({ house: { email: null } })).toEqual(['The e-mail for customers is missing.'])
    expect(lacks({ house: { email: null }, s: { customerEmail: 'orders@test.invalid' } })).toEqual([])
  })
  it('one boutique has to be complete, not every one', () => {
    const bare = (x: Partial<Boutique>) => aBoutique(2, 'Calicut', x), no = ['There is no boutique with an address, a phone number and opening hours.']
    for (const x of [{ streetAddress: ' ' }, { phone: '' }, { hours: [] }, { hours: [{ days: [], opens: '10:00', closes: '19:00' }] }] as Partial<Boutique>[]) expect([lacks({ boutiques: [bare(x)] }), lacks({ boutiques: [bare(x), KOCHI] })]).toEqual([no, []])
  })
  it('the yearly check is complete, signed, not in the future, and holds until the same day a year later', () => {
    const no = ['The yearly check is not signed, or older than a year.'], signed = (signedOn: string | null, x: Partial<Selling> = {}) => lacks({ s: { signedOn, ...x } })
    expect([signed('2025-12-26T06:30:00.000Z'), signed('2025-12-25T06:30:00.000Z'), signed(null), signed('2026-12-27T06:30:00.000Z')]).toEqual([[], no, no, no])
    for (const gone of ['checkFrom', 'checkTo', 'checkFixed', 'checkedBy', 'signedBy']) expect([gone, lacks({ s: { [gone]: null } })]).toEqual([gone, no])
    const warns = (signedOn: string, x: Partial<Selling> = {}) => look({ s: { signedOn, ...x } }).warnings
    expect([warns('2026-01-26T06:30:00.000Z'), warns('2026-01-24T06:30:00.000Z')]).toEqual([[], ['The yearly check runs out on 24 January 2027.']])
  })
  it('mail has arrived from the server that sends today', () => {
    const no = ['No test mail has arrived yet.']
    expect(lacks({ s: { mailProvenAt: null } })).toEqual(no)
    for (const other of [{ SMTP_HOST: 'other.test.invalid' }, { SMTP_USER: 'other' }, { SMTP_FROM: 'other@test.invalid' }]) expect(lacks({ env: { ...REAL, ...other } })).toEqual(no)
    expect(lacks({ env: { ...REAL, CRON_SECRET: ' ' } })).toEqual(['The timer is not set (CRON_SECRET).'])
    // What is kept of the server in the admin does not tell which one it is.
    expect(mailServer(REAL)).toMatch(/^[0-9a-f]{16}$/)
  })
})

describe('once it is open', () => {
  it('a check that has run out and a new mail server only warn, whatever else goes closes it again', () => {
    const open = (x: Partial<Selling> = {}, env: object = {}) => look({ s: { on: true, ...x }, env: { ...REAL, ...env } })
    expect(open({ signedOn: '2025-12-25T06:30:00.000Z' })).toEqual({ missing: [], warnings: ['The yearly check ran out on 25 December 2026.'] })
    expect(open({}, { SMTP_HOST: 'other.test.invalid' })).toEqual({ missing: [], warnings: ['No test mail has arrived since the mail server was changed.'] })
    // Next year's check is begun while the shop is open.
    expect(open({ signedOn: null, signedBy: null })).toEqual({ missing: [], warnings: ['The yearly check is not signed, or older than a year.'] })
    expect([open({ mailProvenAt: null }).missing, open({}, { SMTP_HOST: '' }).missing, open({ mobile: null }).missing, open({}, { RAZORPAY_KEY_SECRET: '' }).missing].map((m) => m.length)).toEqual([1, 1, 1, 1])
  })
  it('it warns when the owner’s own terms speak of a courier and none is entered', () => {
    const terms = (orderTerms: string, x: Partial<Selling> = { courierLimit: null }) => look({ s: x, facts: { id: 1, orderTerms } as Asked['facts'] }).warnings.filter((w) => /terms/.test(w))
    const says = ['The terms beside the price speak of a courier, but none is entered.']
    expect([terms('We send it by insured courier.'), terms('Insured delivery.'), terms('You collect it.'), terms(TERMS.ready), terms('We send it by insured courier.', {})]).toEqual([says, says, [], [], []])
  })
})
