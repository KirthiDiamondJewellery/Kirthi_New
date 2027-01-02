import { createHash } from 'node:crypto'
import type { Payload, PayloadRequest } from 'payload'
import { refresh } from '@/hooks/revalidate'
import { BOUTIQUES_IN_ORDER } from './contact'
import { idOf } from './eachBox'
import { dayInWords, indiaDate } from './india'
import type { Boutique, Facts, Kept, Keys, Mode, Selling, Shop, Site, SiteSetting } from './orders/contract'
import { waysOf } from './orders/quote'
import { ownTerms } from './orders/texts'
import { siteOrigin } from './site'

/** Whether the shop is open, in trial or closed, what it lacks, and what everybody has to know of the house (section 4). */

type Env = Record<string, string | undefined>
const is = (v?: string | null) => Boolean(v?.trim())

/** The forms of business, in the words of their papers. */
export const FORMS = [{ value: 'proprietorship', label: 'Sole proprietorship' }, { value: 'partnership', label: 'Partnership' }, { value: 'llp', label: 'LLP' }, { value: 'company', label: 'Private limited company' }] as const
export const formOf = (form: Selling['businessForm']) => FORMS.find((f) => f.value === form)?.label ?? null
/** The pages that say what applies when somebody buys, as they stand in the settings and at the foot of every page. */
export const SELLER_PAGES = [
  { field: 'returnsPage', name: 'Returns and cancelling' }, { field: 'deliveryPage', name: 'Delivery' }, { field: 'paymentPage', name: 'Prices and payment' },
  { field: 'privacyPage', name: 'Privacy' }, { field: 'termsPage', name: 'Terms' }, { field: 'accessPage', name: 'Accessibility' },
] as const
/** Where a buyer can turn to when he does not agree with a payment. */
export const RAZORPAY_CONTACT = 'Razorpay Payments Private Limited, 1st Floor, SJR Cyber, 22 Laskar Hosur Road, Adugodi, Bengaluru 560030, razorpay.com/support'

// ---- Trial or real ----
const three = (env: Env) => [env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET, env.RAZORPAY_WEBHOOK_SECRET].every(is)
const kind = (env: Env) => /^rzp_(live|test)_/.exec(env.RAZORPAY_KEY_ID?.trim() ?? '')?.[1]
/** Real keys count on the real site alone, and keys for trials everywhere else. So money never moves in a trial, and no trial is taken for a purchase. */
export function place(env: Env): Mode | null {
  const at = env.VERCEL_ENV === 'production' ? 'live' : 'test'
  return three(env) && kind(env) === at ? at : null
}
/** What a new row gets, also one that is made in a boutique before any key exists. */
export const modeNow = (env: Env = process.env): Mode => (place(env) === 'test' ? 'test' : 'live')
/** Another address than Razorpay's own is for the stand-in, so it counts in a trial only. */
export const keysOf = (env: Env = process.env): Keys | null =>
  place(env) && { id: env.RAZORPAY_KEY_ID!.trim(), secret: env.RAZORPAY_KEY_SECRET!.trim(), webhook: env.RAZORPAY_WEBHOOK_SECRET!.trim(), api: (place(env) === 'test' && env.RAZORPAY_API?.trim()) || 'https://api.razorpay.com' }
const keysProblem = (env: Env) =>
  !three(env) ? 'Razorpay’s three keys are not set. They are entered at the host, not here.'
  : kind(env) === 'test' ? 'The site has keys for trials. A trial payment would look like a real one.'
  : kind(env) === 'live' ? 'These are the real keys. They work on the real site only.'
  : 'The key ID is not one of Razorpay’s: that begins with rzp_live_. It is entered at the host, not here.'

// ---- Who answers ----
/** Who answers complaints, once all four are entered. Before that the person counts as not named. */
export const officerOf = (house: Pick<SiteSetting, 'complaints'>) => { const c = house.complaints; return c && [c.name, c.title, c.phone, c.email].every(is) ? c : null }
/** The pages that the settings make by themselves, also while nothing can be bought. Each is there as soon as everything is entered that it has to name. */
export const madePages = (house: Pick<SiteSetting, 'complaints'>, s: Pick<Selling, 'legalName'>): ('/complaints' | '/who-you-buy-from')[] => (officerOf(house) ? ['/complaints', ...(is(s.legalName) ? ['/who-you-buy-from' as const] : [])] : [])

// ---- What has to be there first ----
/** Tells one mail server from another without saying which it is. A test mail proves the server it came from, and no other. */
export const mailServer = (env: Env = process.env) => createHash('sha256').update([env.SMTP_HOST, env.SMTP_USER, env.SMTP_FROM].map((x) => x?.trim() ?? '').join('|')).digest('hex').slice(0, 16)

/** Until when the signed yearly check holds, or null while something of it is missing: the certificate on the page of the seller names every one of these. */
export function checkedUntil(s: Selling, now: Date): Date | null {
  if (![s.checkFrom, s.checkTo, s.checkFixed, s.checkedBy, s.signedBy, s.signedOn].every(is) || indiaDate(new Date(s.signedOn!)) > indiaDate(now)) return null
  const until = new Date(s.signedOn!)
  until.setUTCFullYear(until.getUTCFullYear() + 1)
  return until
}

type Asked = { s: Selling; house: Pick<SiteSetting, 'email' | 'complaints'>; facts: Pick<Facts, 'orderTerms' | 'madeToOrderTerms'>; env: Env; pages: Record<string, boolean>; boutiques: Boutique[]; now: Date }
/**
 * What is missing before the shop may open, and what is worth knowing. Once it is open, everything in the first list closes
 * it again. Only the yearly check and a mail server that was changed since the test mail do not: then they are a warning.
 */
export function missing({ s, house, facts, env, pages, boutiques, now }: Asked): { missing: string[]; warnings: string[] } {
  const unless = (there: unknown, says: string) => (there ? [] : [says])
  const person = house.complaints, open = Boolean(s.on), until = checkedUntil(s, now), left = until && Math.round((Date.parse(indiaDate(until)) - Date.parse(indiaDate(now))) / 86_400_000)
  const checked = left !== null && left >= 0, unchecked = 'The yearly check is not signed, or older than a year.', courier = waysOf(0, s).includes('courier')
  const server = is(env.SMTP_HOST), same = s.mailProvenFor === mailServer(env)
  return {
    missing: [
      ...unless(place(env), keysProblem(env)),
      ...unless(is(s.legalName), 'The legal name is missing.'), ...unless(s.businessForm, 'The form of business is missing.'),
      ...unless(!['llp', 'company'].includes(s.businessForm ?? '') || is(s.companyNumber), 'The company number is missing.'),
      ...unless(is(s.headOffice), 'The address of the head office is missing.'), ...unless(is(s.gstin), 'The GSTIN is missing.'), ...unless(is(s.mobile), 'The mobile number for customers is missing.'),
      ...unless(is(s.customerEmail) || is(house.email), 'The e-mail for customers is missing.'),
      ...unless(officerOf(house), 'Nobody is named for complaints: name, designation, phone and e-mail. They are entered in the site settings.'),
      ...unless(s.businessForm !== 'company' || is(person?.nodalOfficer), 'The nodal officer is missing. The name is entered in the site settings, beside who answers complaints.'),
      ...SELLER_PAGES.flatMap(({ field, name }) => unless(field === 'accessPage' || pages[field], `This page is not published yet: ${name}.`)),
      ...unless(boutiques.some((b) => is(b.streetAddress) && is(b.phone) && b.hours?.some((h) => h.days?.length)), 'There is no boutique with an address, a phone number and opening hours.'),
      ...unless(s.enquiryMonths, 'It is not entered how many months an enquiry is kept. The box stands under “Rarely changed”.'),
      ...unless(checked || open, unchecked),
      ...unless(server, 'The site cannot send mail. The mail server is entered at the host, not here.'), ...unless(!server || (s.mailProvenAt && (same || open)), 'No test mail has arrived yet.'),
      ...unless(is(env.CRON_SECRET), 'The timer is not set (CRON_SECRET).'),
    ],
    warnings: [
      ...unless(courier, 'No contract with an insured courier is entered. Pieces can only be collected.'),
      ...unless(is(s.landline), 'The landline for customers is missing. The rules name one.'),
      ...unless(s.helplineSince, 'The house is not entered as a partner of the National Consumer Helpline. This is a duty from 1 January 2027.'),
      ...unless(pages.accessPage, 'The page Accessibility is not published.'),
      ...unless(courier || !ownTerms(facts).some((t) => /insured|courier/i.test(t)), 'The terms beside the price speak of a courier, but none is entered.'),
      ...(until && left !== null && left <= 30 && (checked || open) ? [`The yearly check ${checked ? 'runs' : 'ran'} out on ${dayInWords(until.toISOString())}.`] : unless(checked || !open, unchecked)),
      ...unless(!open || !server || !s.mailProvenAt || same, 'No test mail has arrived since the mail server was changed.'),
    ],
  }
}

// ---- Read from the database ----
/** What sentences and rules have to know of the house: its settings, its boutiques, its address and the time. */
export async function siteNow(payload: Payload, now: Date, req?: PayloadRequest): Promise<Site> {
  const [s, house, facts, boutiques] = await Promise.all([
    payload.findGlobal({ slug: 'selling', depth: 0, req }), payload.findGlobal({ slug: 'site-settings', depth: 0, req }), payload.findGlobal({ slug: 'facts', depth: 0, req }),
    payload.find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: BOUTIQUES_IN_ORDER, pagination: false, depth: 0, req }),
  ])
  return { s, house, facts, boutiques: boutiques.docs, url: siteOrigin() || 'http://localhost:3000', now }
}
/** The pages chosen in the settings that are on the site just now, in the order of the settings. */
export async function pagesOf(payload: Payload, s: Selling, req?: PayloadRequest): Promise<{ field: string; name: string; path: string }[]> {
  const chosen = SELLER_PAGES.flatMap(({ field }) => { const id = idOf(s[field]); return id === null ? [] : [{ field, id }] })
  if (!chosen.length) return []
  const { docs } = await payload.find({ collection: 'policies', where: { and: [{ id: { in: chosen.map((c) => c.id) } }, { _status: { equals: 'published' } }] }, pagination: false, depth: 0, select: { title: true, slug: true }, req })
  return chosen.flatMap(({ field, id }) => { const page = docs.find((d) => d.id === id); return page ? [{ field, name: page.title, path: `/${page.slug}` }] : [] })
}
/** The two lists for these settings, also for settings that are only about to be saved. */
export const lackOf = async (payload: Payload, site: Site, req?: PayloadRequest) =>
  missing({ ...site, env: process.env, pages: Object.fromEntries((await pagesOf(payload, site.s, req)).map((p) => [p.field, true])) })

/**
 * What stands in `payload.kv`, each with its type in `Kept`. While the shop has closed itself, `pause` says since when and why.
 * `refusals` counts how often in a row Razorpay has refused to make a link. `tidy` is the last run of the timer, and `number`
 * the last number of an order that was used, typed in after a backup was restored.
 */
export const KV = { pause: 'shop:pause', refusals: 'shop:refusals', tidy: 'shop:tidy', number: 'shop:number' } as const satisfies Record<keyof Kept, string>
export async function shopOf(payload: Payload, site: Site): Promise<Shop> {
  const at = place(process.env), [lack, pause] = await Promise.all([lackOf(payload, site), payload.kv.get<Kept['pause']>(KV.pause)])
  // In a trial the lists are shown and nothing more, so that the way can be tried before the owner has answered.
  const open = site.s.on && at && !pause && (at === 'test' || !lack.missing.length)
  return { state: open ? at : 'closed', mode: modeNow(), ...lack, pause, s: site.s }
}
export const shopNow = async (payload: Payload): Promise<Shop> => shopOf(payload, await siteNow(payload, new Date()))

/** The site closes the shop itself, with the reason in the words of whoever refused. Every page is made anew, because each one that could sell now says so. */
export async function pauseShop(payload: Payload, text: string) {
  await payload.kv.set(KV.pause, { at: new Date().toISOString(), text })
  await refresh()
}
export async function resumeShop(payload: Payload) {
  for (const key of [KV.pause, KV.refusals]) await payload.kv.delete(key)
  await refresh()
}
