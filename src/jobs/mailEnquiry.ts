import type { Payload, PayloadRequest, TaskConfig, Where } from 'payload'
import { isEditorOrOwner } from '@/access'
import { BOUTIQUES_IN_ORDER, readable } from '@/lib/contact'
import { sendMail } from '@/lib/mailFoot'
import { IN_USE } from '@/lib/marks'
import type { Enquiry } from '@/payload-types'

/** What went wrong, for the log: the kind of fault, never the visitor's words. A database error repeats the whole request in its message. */
export const fault = (e: unknown) => {
  const x = (e ?? {}) as { name?: string; code?: string; cause?: { code?: string; constraint?: string; table?: string } }
  return { kind: x.name, code: x.code ?? x.cause?.code, constraint: x.cause?.constraint, table: x.cause?.table }
}
const why = (e: unknown) => fault(e).code ?? fault(e).kind

/** A mail the mail server did not take is tried again after 5, 10, 20, 40 and 80 minutes and then every two hours, for two days in all. So a server that is back is asked soon, however long it was gone. */
const TRIES = 28
const again: Pick<TaskConfig, 'retries' | 'onFail'> = {
  retries: { attempts: TRIES },
  onFail: ({ job, taskStatus }) => { job.waitUntil = new Date(Date.now() + Math.min(5 * 2 ** (taskStatus?.totalTried ?? 0), 120) * 60_000).toISOString() },
}
/** While very many requests come in, the mail that says so comes again after this many hours. */
const EVERY_HOURS = 3

const inAdmin = () => `${(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')}/admin/collections/enquiries`
const boutiqueOf = (e: Enquiry) => (typeof e.boutique === 'object' ? e.boutique : null)
const houseMail = async (payload: Payload) => (await payload.findGlobal({ slug: 'site-settings', depth: 0 })).email

/** The request and where its mail goes: to the boutique, or to the house when none was chosen or the boutique has no address. */
async function requestAndAddress(payload: Payload, id: number | string) {
  const e = await payload.findByID({ collection: 'enquiries', id, depth: 1, disableErrors: true })
  return e && { e, to: boutiqueOf(e)?.enquiryEmail || boutiqueOf(e)?.email || (await houseMail(payload)) }
}
async function write(payload: Payload, e: Enquiry, to: string) {
  const boutique = boutiqueOf(e)?.name ?? e.boutiqueChoice
  await sendMail(payload, {
    to, subject: `${e.context || 'Consultation request'}: ${e.rightName || e.name}`,
    // The form asks for no address. Where a visitor left one all the same, an answer to this mail goes to them.
    ...(e.email ? { replyTo: { name: '', address: e.email } } : {}),
    text: [`Name: ${e.rightName ? `${e.rightName} (sent as: ${e.name})` : e.name}`, `Phone: ${e.rightPhone ? `${readable(e.rightPhone)} (sent as: ${readable(e.phone)})` : readable(e.phone)}${e.phoneTyped ? ` (typed: ${e.phoneTyped})` : ''}`, e.email ? `Email: ${e.email}` : null, boutique ? `Boutique: ${boutique}` : null,
      e.page ? `Sent from: ${e.page}` : null, e.doubt ? `Note: ${e.doubt}` : null, '', e.message ?? '', '', `Open in the admin: ${inAdmin()}/${e.id}`].filter((l) => l !== null).join('\n'),
  })
}

/**
 * Tells the boutique about a request. It runs as soon as the visitor has their answer. When the mail server refuses,
 * the timed call tries again for two days, and until it succeeds the request says so in the admin.
 */
export const mailEnquiry: TaskConfig<'mail-enquiry'> = {
  ...again,
  slug: 'mail-enquiry',
  inputSchema: [{ name: 'enquiry', type: 'number', required: true }],
  handler: async ({ input, job, req: { payload } }) => {
    const { e, to } = (await requestAndAddress(payload, input.enquiry)) ?? {}
    if (!e || e.mail === 'sent' || e.doNotUse) return { output: {} }
    const note = (mail: Enquiry['mail']) => payload.update({ collection: 'enquiries', id: e.id, data: { mail, mailedTo: mail === 'sent' ? to : null }, context: { ownNote: true } })
    if (!to || !process.env.SMTP_HOST) { await note('off'); return { output: {} } }
    try {
      await write(payload, e, to)
    } catch (x) {
      const last = (job.totalTried ?? 0) >= TRIES
      payload.logger.error({ enquiry: e.id, ...fault(x) }, `The email about an enquiry could not be sent. The enquiry is stored, and ${last ? 'the mail is given up after two days. It can be sent from the admin' : 'the mail is tried again'}.`)
      await note(last ? 'given-up' : 'failed')
      // The queue keeps the text of this error, so it holds nothing of the request.
      throw new Error(`The mail server did not take the mail (${why(x)}).`)
    }
    await note('sent')
    return { output: {} }
  },
}

const says = (message: string, status: number) => Response.json({ errors: [{ message }] }, { status })

/** The same mail, sent by a person with one press when it did not go out by itself. */
export async function mailNow(req: PayloadRequest): Promise<Response> {
  const { payload } = req
  if (!isEditorOrOwner({ req })) return says('An editor or the owner does this.', 403)
  const { e, to } = (await requestAndAddress(payload, String(req.routeParams?.id))) ?? {}
  if (!e) return says('This request is not there any more.', 404)
  if (e.doNotUse) return says('This request is not used any more, so no mail goes out about it. If the tick is a mistake, take it away and save first.', 409)
  if (e.mail === 'sent') return says(`This mail has gone out already, to ${e.mailedTo}.`, 409)
  if (!process.env.SMTP_HOST) return says('No mail server is set, so the site cannot send mails yet. Whoever looks after the site sets one.', 400)
  if (!to) return says('There is no address to send it to. Enter one in the boutique under “Send enquiries for this boutique to”, or in Site settings under “Email”.', 400)
  try {
    await write(payload, e, to)
  } catch (x) {
    payload.logger.error({ enquiry: e.id, ...fault(x) }, 'The email about an enquiry could not be sent from the admin.')
    // Not 502: Cloudflare puts a page of its own in the place of such an answer, and nobody would read this sentence.
    return says(`The mail server did not take the mail. Try again later, or answer from here. Whoever looks after the site finds the reason in the log: ${why(x)}.`, 424)
  }
  await payload.update({ collection: 'enquiries', id: e.id, data: { mail: 'sent', mailedTo: to }, req })
  return Response.json({ sentTo: to })
}

/** What is queued of the mail below, the oldest first. One that was cut off in the middle stays "at work" for ever: the host ends every call after five minutes, so after a quarter of an hour it does not count any more. */
const toCome = async (payload: Payload) => (await payload.find({ collection: 'payload-jobs', where: { and: [
  { taskSlug: { equals: 'mail-held-back' } }, { completedAt: { exists: false } }, { hasError: { not_equals: true } },
  { or: [{ processing: { not_equals: true } }, { updatedAt: { greater_than: new Date(Date.now() - 15 * 60_000).toISOString() } }] },
] }, sort: 'id', limit: 100, depth: 0 })).docs
const isLater = (at?: string | null) => Boolean(at && Date.parse(at) > Date.now())

/**
 * While very many requests come in they are not mailed one by one. One mail tells the house and every boutique at once,
 * and again every three hours with how many wait, for as long as more are held back.
 */
export const mailHeldBack: TaskConfig<'mail-held-back'> = {
  ...again,
  slug: 'mail-held-back',
  // When the mail before this one was written. Empty for the first.
  inputSchema: [{ name: 'since', type: 'text' }],
  handler: async ({ input, job, req: { payload } }) => {
    // Requests that came in at the same moment may each have asked for this mail. The first one sends it.
    if ((await toCome(payload)).some((o) => o.id < job.id || (o.id !== job.id && isLater(o.waitUntil)))) return { output: {} }
    const now = new Date().toISOString()
    const count = async (where: Where) => (await payload.count({ collection: 'enquiries', where: { and: [{ mail: { equals: 'many' } }, IN_USE, where] } })).totalDocs
    const waiting = await count({ status: { equals: 'new' } })
    if (!waiting || (input.since && !(await count({ createdAt: { greater_than: input.since } })))) return { output: {} }
    const shops = (await payload.find({ collection: 'boutiques', where: { _status: { equals: 'published' } }, sort: BOUTIQUES_IN_ORDER, limit: 10, depth: 0 })).docs
    const to = [...new Set([await houseMail(payload), ...shops.map((b) => b.enquiryEmail || b.email)].filter(Boolean))].join(', ')
    if (!to || !process.env.SMTP_HOST) return { output: {} }
    try {
      await sendMail(payload, {
        to, subject: 'Very many requests are coming in from the website',
        text: `Far more requests are coming in than usual. They may not all be from people.\n\nUntil it calms down they are not mailed one by one. Every one of them is stored. ${waiting} of them ${waiting === 1 ? 'waits' : 'wait'} for an answer in the admin:\n${inAdmin()}\n\nThis mail comes again every ${EVERY_HOURS} hours for as long as it goes on.`,
      })
    } catch (x) {
      payload.logger.error(fault(x), 'The email that very many enquiries are coming in could not be sent. It is tried again.')
      throw new Error(`The mail server did not take the mail (${why(x)}).`)
    }
    await payload.jobs.queue({ task: 'mail-held-back', input: { since: now }, waitUntil: new Date(Date.now() + EVERY_HOURS * 3600_000) })
    return { output: {} }
  },
}

/** The job that is due now that a request was held back: the first one, or the next when its time has come and nobody has called it. Nothing while it has time. */
export async function dueHeldBack(payload: Payload) {
  const [next] = await toCome(payload)
  return !next ? payload.jobs.queue({ task: 'mail-held-back', input: {} }) : isLater(next.waitUntil) ? null : next
}
