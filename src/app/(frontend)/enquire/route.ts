import { NextResponse, after, type NextRequest } from 'next/server'
import type { Payload, Where } from 'payload'
import { fault } from '@/jobs/mailEnquiry'
import { cms } from '@/lib/cms'
import { doubtAbout, signTime, validateEnquiry, type EnquiryInput } from '@/lib/enquiry'
import { noteLostRequest } from '@/lib/failed'
import { senderOf, tooMany } from '@/lib/visitor'

export const dynamic = 'force-dynamic'
const secret = () => process.env.PAYLOAD_SECRET || 'dev'
const HOUR = 3600_000
/** From one connection in an hour: above the first figure a request is stored and marked, above the second it is refused. Whole towns share one address on a mobile network. */
const PER_HOUR = { marked: 5, refused: 30 }
/** Requests that look automated, from anywhere, in a day. Above this they are refused, so nobody can fill the database. */
const DOUBTFUL_PER_DAY = 500
/** From everywhere together in an hour. Above this they are stored and marked, and one mail says that very many are coming in. */
const MANY_PER_HOUR = 60

/** The numbers to call when a request cannot be taken. Kept from the last time they were read, in case the database is what failed. */
let numbers = ''
async function numbersToCall(payload?: Payload) {
  try {
    const shops = payload ? (await payload.find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: 'name', limit: 5, depth: 0 })).docs : []
    if (shops.length) numbers = shops.map((b) => `${b.locality} ${b.phone}`).join(' or ')
  } catch {}
  return numbers ? `Please call ${numbers}.` : 'Please call the boutique.'
}

/** What was sent, in words. Anything else that somebody puts into a request, a list, a file or nothing at all, is left out. */
async function sentWith(request: NextRequest) {
  const json = (request.headers.get('content-type') ?? '').includes('application/json')
  const all: unknown = json ? await request.json().catch(() => null) : Object.fromEntries((await request.formData().catch(() => new FormData())).entries())
  return Object.fromEntries(Object.entries(all ?? {}).filter(([, v]) => typeof v === 'string')) as Record<string, string>
}

/**
 * Receives the consultation request and piece enquiry forms. Everything is checked here, on the server.
 * The form works without JavaScript: a plain post is answered with a redirect to the contact page, which shows the answer.
 * The visitor is thanked only once the request is stored; when it cannot be, they are told so and given the numbers.
 */
export async function POST(request: NextRequest) {
  const wantsJson = (request.headers.get('accept') ?? '').includes('application/json')
  const raw = await sentWith(request)
  // Asked about a piece, the page goes on showing which one.
  const about = raw.piece && /^\d{1,9}$/.test(raw.piece) ? `&piece=${raw.piece}` : ''
  const reply = (status: number, body: Record<string, unknown>, query: string) =>
    wantsJson ? NextResponse.json(body, { status }) : NextResponse.redirect(new URL(`/contact?${query}${about}#enquire-form`, request.nextUrl.origin), 303)
  const thanks = () => reply(200, { ok: true }, `sent=${signTime(secret())}`)

  const result = validateEnquiry(raw as EnquiryInput)
  if (!result.ok) return reply(400, { ok: false, errors: result.errors }, `error=${Object.keys(result.errors).join(',')}`)

  let payload: Payload | undefined
  try {
    payload = await cms()
    const { boutiqueChoice, ...data } = result.data
    let doubt = doubtAbout({ website: raw.website, message: raw.message }, raw.t, secret())
    const ago = (ms: number) => ({ greater_than: new Date(Date.now() - ms).toISOString() })

    // The same words from the same number a moment ago: a second tap, or a retry after the reply was lost on the way.
    const same = await payload.count({ collection: 'enquiries', where: { and: [{ phone: { equals: data.phone } }, { name: { equals: data.name } }, { createdAt: ago(HOUR / 6) }, data.message ? { message: { equals: data.message } } : { message: { exists: false } }, data.context ? { context: { equals: data.context } } : { context: { exists: false } }] } })
    if (same.totalDocs) return thanks()

    const sender = senderOf(request.headers, secret()), crowd = await tooMany(payload, sender)
    if (crowd) return reply(429, { ok: false, errors: { form: `${crowd[1]} ${await numbersToCall(payload)}` } }, `error=${crowd[0]}`)
    const recent = (await payload.count({ collection: 'enquiries', where: { and: [{ sender: { equals: sender } }, { createdAt: ago(HOUR) }] } })).totalDocs
    const flood = recent >= PER_HOUR.refused || (doubt && (await payload.count({ collection: 'enquiries', where: { and: [{ doubt: { exists: true } }, { createdAt: ago(24 * HOUR) }] } })).totalDocs >= DOUBTFUL_PER_DAY)
    if (flood) return reply(429, { ok: false, errors: { form: `Too many requests have come from this connection. ${await numbersToCall(payload)}` } }, 'error=many')
    if (!doubt && recent >= PER_HOUR.marked) doubt = { reason: `Request number ${recent + 1} from this connection within an hour.`, robot: false }
    // From everywhere together. Robots are left out, or they could stop the mails about everybody else.
    const lately = (where: Where) => payload!.count({ collection: 'enquiries', where: { and: [{ createdAt: ago(HOUR) }, where] } }).then((r) => r.totalDocs)
    const many = !doubt?.robot && (await lately({ mail: { not_equals: 'doubtful' } })) >= MANY_PER_HOUR
    if (many) doubt = { reason: `${doubt ? doubt.reason + ' ' : ''}Very many requests came in within this hour.`, robot: false }
    const mail = doubt?.robot ? 'doubtful' : !process.env.SMTP_HOST ? 'off' : many ? 'many' : 'waiting'
    const tellThatMany = mail === 'many' && !(await lately({ mail: { equals: 'many' } }))

    const boutique = boutiqueChoice ? (await payload.find({ collection: 'boutiques', where: { and: [{ slug: { equals: boutiqueChoice } }, { _status: { equals: 'published' } }] }, limit: 1, depth: 0 })).docs[0] : null
    // A piece that has been taken away since the page was opened must not stop the request.
    const piece = raw.piece && /^\d{1,9}$/.test(raw.piece) ? (await payload.find({ collection: 'pieces', where: { id: { equals: Number(raw.piece) } }, limit: 1, depth: 0, select: { name: true } })).docs[0]?.id : undefined
    const doc = await payload.create({ collection: 'enquiries', data: { ...data, boutiqueChoice, boutique: boutique?.id, piece, sender, doubt: doubt?.reason, status: 'new', mail } })

    // Tell the boutique, once the visitor has their answer. The request is stored by now, whatever happens to the mail.
    if (mail === 'waiting' || tellThatMany) {
      const p = payload
      try {
        const job = await p.jobs.queue({ task: 'mail-enquiry', input: { enquiry: doc.id, many: tellThatMany } })
        after(() => p.jobs.runByID({ id: job.id, silent: true }).catch((e) => p.logger.error({ enquiry: doc.id, ...fault(e) }, 'The email about an enquiry waits for the timed call.')))
      } catch (e) {
        p.logger.error({ enquiry: doc.id, ...fault(e) }, 'The email about an enquiry could not be queued. The enquiry is stored.')
      }
    }
    return thanks()
  } catch (e) {
    const wrong = ((e as { data?: { errors?: { path?: string }[] } })?.data?.errors ?? []).map((x) => x.path).filter((x): x is string => ['name', 'phone', 'email', 'message'].includes(x ?? ''))
    if (wrong.length) return reply(400, { ok: false, errors: Object.fromEntries(wrong.map((f) => [f, `Please check the ${f === 'phone' ? 'phone number' : f}.`])) }, `error=${wrong.join(',')}`)
    noteLostRequest(e)
    const told = 'An enquiry could not be stored. The visitor was asked to call.'
    if (payload) payload.logger.error(fault(e), told)
    else console.error(told, fault(e))
    return reply(503, { ok: false, errors: { form: `Your request could not be stored just now. ${await numbersToCall(payload)}` } }, 'error=down')
  }
}
