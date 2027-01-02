import { NextResponse, after, type NextRequest } from 'next/server'
import type { Payload, Where } from 'payload'
import { dueHeldBack, fault } from '@/jobs/mailEnquiry'
import { cms } from '@/lib/cms'
import { BOUTIQUES_IN_ORDER } from '@/lib/contact'
import { AMONG_ROBOTS, doubtAbout, signTime, validateEnquiry, type EnquiryInput } from '@/lib/enquiry'
import { noteLostRequest } from '@/lib/failed'
import { IN_USE } from '@/lib/marks'
import { senderOf, tooMany } from '@/lib/visitor'

export const dynamic = 'force-dynamic'
const secret = () => process.env.PAYLOAD_SECRET || 'dev'
const HOUR = 3600_000
/** From one connection in an hour: above the first figure a request is stored and marked, above the second it is refused. Whole towns share one address on a mobile network. */
const PER_HOUR = { marked: 5, refused: 30 }
/** Requests from machines, from anywhere, in a day. Above this the next one of them is refused, so they cannot fill the database. A request with only a remark beside it is a person's, and neither counts nor is refused. */
const ROBOTS_PER_DAY = 500
/** From everywhere together in an hour. Above this they are stored and marked, and one mail every few hours says that very many are coming in. */
const MANY_PER_HOUR = 60

const inWords = (numbers: { place: string; phone: string }[]) => numbers.map((n) => `${n.place} ${n.phone}`).join(' or ')
let numbers: string | undefined
/**
 * The numbers to call when a request cannot be taken. Often the database is what failed, so they are kept from the last
 * time they were read, and until then they are those the site was built with. A visitor does not wait long for newer ones.
 */
async function numbersToCall(payload?: Payload) {
  try {
    const shops = payload && (await Promise.race([
      payload.find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: BOUTIQUES_IN_ORDER, limit: 5, depth: 0 }),
      new Promise<never>((_, reject) => { setTimeout(reject, 3000).unref() }),
    ])).docs
    if (shops?.length) numbers = inWords(shops.map((b) => ({ place: b.locality, phone: b.phone })))
  } catch {}
  return `Please call ${numbers || inWords(JSON.parse(process.env.HOUSE_NUMBERS || '[]')) || 'the boutique'}.`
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
  // The page goes on showing which piece it is about, and which boutique was chosen.
  const pieceId = /^\d{1,9}$/.test(raw.piece ?? '') ? Number(raw.piece) : null
  const about = `${pieceId ? `&piece=${pieceId}` : ''}${/^[a-z0-9/-]{1,200}$/.test(raw.boutique ?? '') ? `&boutique=${raw.boutique}` : ''}`
  // The address begins at the root and not with a name: behind some hosts the server knows itself only as "localhost".
  const reply = (status: number, body: Record<string, unknown>, query: string) =>
    wantsJson ? NextResponse.json(body, { status }) : new NextResponse(null, { status: 303, headers: { location: `/contact?${query}${about}#enquire-form` } })
  const thanks = () => reply(200, { ok: true }, `sent=${signTime(secret())}`)

  const result = validateEnquiry(raw as EnquiryInput)
  if (!result.ok) return reply(400, { ok: false, errors: result.errors }, `error=${Object.keys(result.errors).join(',')}`)

  let payload: Payload | undefined
  try {
    payload = await cms()
    const { boutiqueChoice, ...data } = result.data
    let doubt = doubtAbout({ website: raw.website, message: raw.message }, raw.t, secret())
    const ago = (ms: number) => ({ greater_than: new Date(Date.now() - ms).toISOString() })

    const boutique = boutiqueChoice ? (await payload.find({ collection: 'boutiques', where: { and: [{ slug: { equals: boutiqueChoice } }, { _status: { equals: 'published' } }] }, limit: 1, depth: 0 })).docs[0] : null
    // The page of a boutique says what the request is about before anybody has chosen. Whoever then asks for the other one, or for none, means that.
    if (data.context?.startsWith('Consultation at ')) data.context = boutique ? `Consultation at ${boutique.name}` : 'Consultation request'
    // A piece that has been taken away since the page was opened must not stop the request.
    const piece = pieceId ? (await payload.find({ collection: 'pieces', where: { id: { equals: pieceId } }, limit: 1, depth: 0, select: { name: true } })).docs[0]?.id : undefined

    // The very same request a moment ago: a second tap, or a retry after the reply was lost on the way. With anything
    // changed it is a correction, and a request of its own. The number counts as it is dialled, not as it was typed.
    const { phoneTyped: _, ...said } = data
    const same = await payload.count({ collection: 'enquiries', where: { and: [{ createdAt: ago(HOUR / 6) }, IN_USE, ...Object.entries({ ...said, boutiqueChoice, piece }).map(([field, v]): Where => ({ [field]: v ? { equals: v } : { exists: false } }))] } })
    if (same.totalDocs) return thanks()

    const sender = senderOf(request.headers, secret()), crowd = await tooMany(payload, sender)
    if (crowd) return reply(429, { ok: false, errors: { form: `${crowd[1]} ${await numbersToCall(payload)}` } }, `error=${crowd[0]}`)
    const recent = (await payload.count({ collection: 'enquiries', where: { and: [{ sender: { equals: sender } }, { createdAt: ago(HOUR) }] } })).totalDocs
    const refused = recent >= PER_HOUR.refused ? ['many', 'Too many requests have come from this connection.']
      : doubt?.robot && (await payload.count({ collection: 'enquiries', where: { and: [{ mail: { equals: 'doubtful' } }, { createdAt: ago(24 * HOUR) }] } })).totalDocs >= ROBOTS_PER_DAY ? ['robots', AMONG_ROBOTS] : null
    if (refused) return reply(429, { ok: false, errors: { form: `${refused[1]} ${await numbersToCall(payload)}` } }, `error=${refused[0]}`)
    if (!doubt && recent >= PER_HOUR.marked) doubt = { reason: `Request number ${recent + 1} from this connection within an hour.`, robot: false }
    // From everywhere together. Robots are left out, or they could stop the mails about everybody else.
    const lately = (where: Where) => payload!.count({ collection: 'enquiries', where: { and: [{ createdAt: ago(HOUR) }, where] } }).then((r) => r.totalDocs)
    const many = !doubt?.robot && (await lately({ mail: { not_equals: 'doubtful' } })) >= MANY_PER_HOUR
    if (many) doubt = { reason: `${doubt ? doubt.reason + ' ' : ''}Very many requests came in within this hour.`, robot: false }
    const mail = doubt?.robot ? 'doubtful' : !process.env.SMTP_HOST ? 'off' : many ? 'many' : 'waiting'

    const doc = await payload.create({ collection: 'enquiries', data: { ...data, boutiqueChoice, boutique: boutique?.id, piece, sender, doubt: doubt?.reason, status: 'new', mail } })

    // The next one may find the database gone, and then the numbers have to be known.
    if (numbers === undefined) after(() => numbersToCall(payload))
    // Tell the boutique, once the visitor has their answer. The request is stored by now, whatever happens to the mail.
    if (mail === 'waiting' || mail === 'many') {
      const p = payload
      try {
        const job = mail === 'many' ? await dueHeldBack(p) : await p.jobs.queue({ task: 'mail-enquiry', input: { enquiry: doc.id } })
        if (job) after(() => p.jobs.runByID({ id: job.id, silent: true }).catch((e) => p.logger.error({ enquiry: doc.id, ...fault(e) }, 'The email about an enquiry waits for the timed call.')))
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
