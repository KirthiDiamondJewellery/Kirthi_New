import { createHash } from 'node:crypto'
import { NextResponse, after, type NextRequest } from 'next/server'
import type { Payload } from 'payload'
import { cms } from '@/lib/cms'
import { doubtAbout, validateEnquiry, type EnquiryInput } from '@/lib/enquiry'

export const dynamic = 'force-dynamic'
const secret = () => process.env.PAYLOAD_SECRET || 'dev'
const safePath = (p: unknown) => (typeof p === 'string' && /^\/(?!\/)[a-z0-9/_-]*$/i.test(p) ? p : '/contact')
const HOUR = 3600_000
/** From one connection in an hour: above the first figure a request is stored and marked, above the second it is refused. Whole towns share one address on a mobile network. */
const PER_HOUR = { marked: 5, refused: 30 }
/** Requests that look automated, from anywhere, in a day. Above this they are refused, so nobody can fill the database. */
const DOUBTFUL_PER_DAY = 500

/** What went wrong, for the log: the kind of fault, never the visitor's words. A database error repeats the whole request in its message. */
const fault = (e: unknown) => {
  const x = (e ?? {}) as { name?: string; code?: string; cause?: { code?: string; constraint?: string; table?: string } }
  return { kind: x.name, code: x.code ?? x.cause?.code, constraint: x.cause?.constraint, table: x.cause?.table }
}

/** The numbers to call when a request cannot be taken. Kept from the last time they were read, in case the database is what failed. */
let numbers = ''
async function numbersToCall(payload?: Payload) {
  try {
    const shops = payload ? (await payload.find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: 'name', limit: 5, depth: 0 })).docs : []
    if (shops.length) numbers = shops.map((b) => `${b.locality} ${b.phone}`).join(' or ')
  } catch {}
  return numbers ? `Please call ${numbers}.` : 'Please call the boutique.'
}

/**
 * Receives the consultation request and piece enquiry forms. Everything is checked here, on the server.
 * The form works without JavaScript: a plain post is answered with a redirect back to the page it came from.
 * The visitor is thanked only once the request is stored; when it cannot be, they are told so and given the numbers.
 */
export async function POST(request: NextRequest) {
  const wantsJson = (request.headers.get('accept') ?? '').includes('application/json')
  const raw = (request.headers.get('content-type') ?? '').includes('application/json')
    ? ((await request.json().catch(() => ({}))) as Record<string, string>)
    : (Object.fromEntries((await request.formData().catch(() => new FormData())).entries()) as Record<string, string>)
  const back = safePath(raw.page)
  const reply = (status: number, body: Record<string, unknown>, query: string) =>
    wantsJson ? NextResponse.json(body, { status }) : NextResponse.redirect(new URL(`${back}?${query}#enquire-form`, request.nextUrl.origin), 303)
  const thanks = () => reply(200, { ok: true }, 'sent=1')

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

    const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
    const sender = createHash('sha256').update(`${secret()}:${ip}`).digest('hex').slice(0, 32)
    const recent = (await payload.count({ collection: 'enquiries', where: { and: [{ sender: { equals: sender } }, { createdAt: ago(HOUR) }] } })).totalDocs
    const flood = recent >= PER_HOUR.refused || (doubt && (await payload.count({ collection: 'enquiries', where: { and: [{ doubt: { exists: true } }, { createdAt: ago(24 * HOUR) }] } })).totalDocs >= DOUBTFUL_PER_DAY)
    if (flood) return reply(429, { ok: false, errors: { form: `Too many requests have come from this connection. ${await numbersToCall(payload)}` } }, 'error=many')
    if (!doubt && recent >= PER_HOUR.marked) doubt = { reason: `Request number ${recent + 1} from this connection within an hour.`, robot: false }

    const boutique = boutiqueChoice ? (await payload.find({ collection: 'boutiques', where: { and: [{ slug: { equals: boutiqueChoice } }, { _status: { equals: 'published' } }] }, limit: 1, depth: 0 })).docs[0] : null
    // A piece that has been taken away since the page was opened must not stop the request.
    const piece = raw.piece && /^\d{1,9}$/.test(raw.piece) ? (await payload.find({ collection: 'pieces', where: { id: { equals: Number(raw.piece) } }, limit: 1, depth: 0, select: { name: true } })).docs[0]?.id : undefined
    const doc = await payload.create({ collection: 'enquiries', data: { ...data, boutiqueChoice, boutique: boutique?.id, piece, sender, doubt: doubt?.reason, status: 'new' } })

    // Tell the boutique, once the visitor has their answer. A failed email never loses the request: it is already stored.
    if (process.env.SMTP_HOST && !doubt?.robot) {
      const to = boutique?.enquiryEmail || boutique?.email || (await payload.findGlobal({ slug: 'site-settings', depth: 0 })).email
      const p = payload
      if (to) after(async () => {
        try {
          await p.sendEmail({
            to, subject: `${data.context || 'Consultation request'}: ${data.name}`,
            text: [`Name: ${data.name}`, `Phone: ${data.phone}`, data.email ? `Email: ${data.email}` : null, boutique ? `Boutique: ${boutique.name}` : boutiqueChoice ? `Boutique: ${boutiqueChoice}` : null,
              data.page ? `Sent from: ${data.page}` : null, doubt ? `Note: ${doubt.reason}` : null, '', data.message ?? '', '', `Open in the admin: ${request.nextUrl.origin}/admin/collections/enquiries/${doc.id}`].filter((l) => l !== null).join('\n'),
          })
        } catch (e) {
          p.logger.error({ enquiry: doc.id, ...fault(e) }, 'The email about an enquiry could not be sent. The enquiry is stored.')
        }
      })
    }
    return thanks()
  } catch (e) {
    const wrong = ((e as { data?: { errors?: { path?: string }[] } })?.data?.errors ?? []).map((x) => x.path).filter((x): x is string => ['name', 'phone', 'email', 'message'].includes(x ?? ''))
    if (wrong.length) return reply(400, { ok: false, errors: Object.fromEntries(wrong.map((f) => [f, `Please check the ${f === 'phone' ? 'phone number' : f}.`])) }, `error=${wrong.join(',')}`)
    const told = 'An enquiry could not be stored. The visitor was asked to call.'
    if (payload) payload.logger.error(fault(e), told)
    else console.error(told, fault(e))
    return reply(503, { ok: false, errors: { form: `Your request could not be stored just now. ${await numbersToCall(payload)}` } }, 'error=down')
  }
}
