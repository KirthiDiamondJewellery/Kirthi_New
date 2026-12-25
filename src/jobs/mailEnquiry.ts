import type { TaskConfig } from 'payload'

/** What went wrong, for the log: the kind of fault, never the visitor's words. A database error repeats the whole request in its message. */
export const fault = (e: unknown) => {
  const x = (e ?? {}) as { name?: string; code?: string; cause?: { code?: string; constraint?: string; table?: string } }
  return { kind: x.name, code: x.code ?? x.cause?.code, constraint: x.cause?.constraint, table: x.cause?.table }
}

/**
 * Tells the boutique about a request. It runs as soon as the visitor has their answer. When the mail server refuses,
 * the timed call tries again for about ten hours, and until it succeeds the request says so in the admin.
 */
export const mailEnquiry: TaskConfig<'mail-enquiry'> = {
  slug: 'mail-enquiry',
  // `many`: very many requests came at once. One mail says so, instead of one for each.
  inputSchema: [{ name: 'enquiry', type: 'number', required: true }, { name: 'many', type: 'checkbox' }],
  retries: { attempts: 6, backoff: { type: 'exponential', delay: 5 * 60_000 } },
  handler: async ({ input, req: { payload } }) => {
    const e = await payload.findByID({ collection: 'enquiries', id: input.enquiry, depth: 1, disableErrors: true })
    if (!e || e.mail === 'sent') return { output: {} }
    const boutique = typeof e.boutique === 'object' ? e.boutique : null
    const to = boutique?.enquiryEmail || boutique?.email || (await payload.findGlobal({ slug: 'site-settings', depth: 0 })).email
    const admin = `${(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')}/admin/collections/enquiries`
    const note = (mail: 'sent' | 'failed' | 'off') => payload.update({ collection: 'enquiries', id: e.id, data: { mail, mailedTo: mail === 'sent' ? to : null }, context: { ownNote: true } })
    if (!to || !process.env.SMTP_HOST) { await note('off'); return { output: {} } }
    try {
      await payload.sendEmail(input.many
        ? { to, subject: 'Very many requests are coming in from the website', text: `Within the last hour far more requests came in than usual. They may not all be from people.\n\nUntil it calms down they are not mailed one by one. Every one of them is stored, so please look in the admin:\n${admin}` }
        : {
            to, subject: `${e.context || 'Consultation request'}: ${e.name}`,
            // An answer to this mail goes to the person who wrote.
            ...(e.email ? { replyTo: { name: '', address: e.email } } : {}),
            text: [`Name: ${e.name}`, `Phone: ${e.phone}`, e.email ? `Email: ${e.email}` : null, boutique ? `Boutique: ${boutique.name}` : e.boutiqueChoice ? `Boutique: ${e.boutiqueChoice}` : null,
              e.page ? `Sent from: ${e.page}` : null, e.doubt ? `Note: ${e.doubt}` : null, '', e.message ?? '', '', `Open in the admin: ${admin}/${e.id}`].filter((l) => l !== null).join('\n'),
          })
    } catch (x) {
      payload.logger.error({ enquiry: e.id, ...fault(x) }, 'The email about an enquiry could not be sent. The enquiry is stored, and the mail is tried again.')
      if (!input.many) await note('failed')
      // The queue keeps the text of this error, so it holds nothing of the request.
      throw new Error(`The mail server did not take the mail (${fault(x).code ?? fault(x).kind}).`)
    }
    if (!input.many) await note('sent')
    return { output: {} }
  },
}
