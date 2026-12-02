import { createHash } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { cms } from '@/lib/cms'
import { looksLikeSpam, validateEnquiry, type EnquiryInput } from '@/lib/enquiry'

export const dynamic = 'force-dynamic'
const secret = () => process.env.PAYLOAD_SECRET || 'dev'
const safePath = (p: unknown) => (typeof p === 'string' && /^\/[a-z0-9/_-]*$/i.test(p) ? p : '/contact')

/**
 * Receives the consultation request and piece enquiry forms. Everything is checked here, on the server.
 * The form works without JavaScript: a plain post is answered with a redirect back to the page it came from.
 */
export async function POST(request: NextRequest) {
  const wantsJson = (request.headers.get('accept') ?? '').includes('application/json')
  const raw = (request.headers.get('content-type') ?? '').includes('application/json')
    ? ((await request.json().catch(() => ({}))) as Record<string, string>)
    : (Object.fromEntries((await request.formData().catch(() => new FormData())).entries()) as Record<string, string>)
  const back = safePath(raw.page)
  const reply = (status: number, body: Record<string, unknown>, query: string) =>
    wantsJson ? NextResponse.json(body, { status }) : NextResponse.redirect(new URL(`${back}?${query}#enquire-form`, request.nextUrl.origin), 303)

  // Automated submissions get the same thanks as a person, and nothing is stored.
  if (looksLikeSpam({ website: raw.website, message: raw.message }, raw.t, secret())) return reply(200, { ok: true }, 'sent=1')

  const result = validateEnquiry(raw as EnquiryInput)
  if (!result.ok) return reply(400, { ok: false, errors: result.errors }, `error=${Object.keys(result.errors).join(',')}`)

  const payload = await cms()
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
  const sender = createHash('sha256').update(`${secret()}:${ip}`).digest('hex').slice(0, 32)
  const hourAgo = new Date(Date.now() - 3600_000).toISOString()
  const recent = await payload.count({ collection: 'enquiries', where: { and: [{ sender: { equals: sender } }, { createdAt: { greater_than: hourAgo } }] } })
  if (recent.totalDocs >= 5) return reply(429, { ok: false, errors: { form: 'Too many requests. Please call the boutique.' } }, 'error=form')

  const { boutiqueChoice, ...data } = result.data
  const boutique = boutiqueChoice ? (await payload.find({ collection: 'boutiques', where: { slug: { equals: boutiqueChoice } }, limit: 1, depth: 0 })).docs[0] : null
  const piece = raw.piece && /^\d+$/.test(raw.piece) ? Number(raw.piece) : undefined
  const doc = await payload.create({ collection: 'enquiries', data: { ...data, boutiqueChoice, boutique: boutique?.id, piece, sender, status: 'new' } })

  // Tell the boutique. A failed email never loses the request: it is already stored.
  try {
    const settings = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    const to = boutique?.enquiryEmail || boutique?.email || settings.email
    if (to && process.env.SMTP_HOST)
      await payload.sendEmail({
        to, subject: `${data.context || 'Consultation request'}: ${data.name}`,
        text: [`Name: ${data.name}`, `Phone: ${data.phone}`, data.email ? `Email: ${data.email}` : null, boutique ? `Boutique: ${boutique.name}` : boutiqueChoice ? `Boutique: ${boutiqueChoice}` : null,
          data.page ? `Sent from: ${data.page}` : null, '', data.message ?? '', '', `Open in the admin: ${request.nextUrl.origin}/admin/collections/enquiries/${doc.id}`].filter((l) => l !== null).join('\n'),
      })
  } catch (e) {
    payload.logger.error({ err: e }, 'enquiry notification failed')
  }
  return reply(200, { ok: true }, 'sent=1')
}
