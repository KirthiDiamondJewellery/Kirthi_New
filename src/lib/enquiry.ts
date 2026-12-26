import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Where } from 'payload'

export type EnquiryInput = Partial<Record<'name' | 'phone' | 'email' | 'boutique' | 'message' | 'context' | 'page' | 'piece', string>>
export type EnquiryData = { name: string; phone: string; email?: string; boutiqueChoice?: string; message?: string; context?: string; page?: string }
type Result = { ok: true; data: EnquiryData } | { ok: false; errors: Record<string, string> }

/** The database takes no control characters, and nobody types them. */
const readable = (v: unknown) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim() : '')
const clean = (v: unknown, max: number) => readable(v).replace(/\s+/g, ' ').slice(0, max + 1)

/** Checks a request on the server. Only the fields a visitor may set are kept; anything else is dropped. */
export function validateEnquiry(input: EnquiryInput): Result {
  const errors: Record<string, string> = {}
  const name = clean(input.name, 120)
  const rawPhone = clean(input.phone, 40)
  const email = clean(input.email, 160)
  const message = readable(input.message)
  if (!name) errors.name = 'Please give your name.'
  else if (name.length > 120) errors.name = 'That name is too long.'
  const digits = rawPhone.replace(/[\s().-]/g, '')
  if (!rawPhone) errors.phone = 'Please give a phone or WhatsApp number.'
  else if (!/^\+?\d{8,15}$/.test(digits)) errors.phone = 'Please check the phone number.'
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Please check the email address.'
  if (message.length > 4000) errors.message = 'Please keep the message under 4,000 characters.'
  if (Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, data: { name, phone: digits, email: email || undefined, boutiqueChoice: clean(input.boutique, 60) || undefined, message: message || undefined, context: clean(input.context, 160) || undefined, page: clean(input.page, 200) || undefined } }
}

/** A time stamp the form carries, signed so it cannot be invented. No cookie, no third party, no puzzle. */
export const signTime = (secret: string, at = Date.now()) => `${at}.${createHmac('sha256', secret).update(String(at)).digest('hex').slice(0, 32)}`
export function verifyTime(secret: string, stamp?: string | null): number | null {
  const [at, sig] = (stamp ?? '').split('.')
  if (!at || !sig || !/^\d+$/.test(at)) return null
  // Compared as bytes, and so are the lengths: an accented letter has two, and two lengths that differ throw.
  const want = Buffer.from(createHmac('sha256', secret).update(at).digest('hex').slice(0, 32)), got = Buffer.from(sig)
  return got.length === want.length && timingSafeEqual(got, want) ? Number(at) : null
}

/** Something unusual about a request, in words for staff. `robot` means that it is almost certainly not a person. */
export type Doubt = { reason: string; robot: boolean }

/**
 * Looks at how a form was sent. Nothing is thrown away because of it: a weak connection, a slow phone or a helpful
 * browser extension can each make a real request look unusual, so the request is stored with the reason beside it.
 */
export function doubtAbout(input: { website?: string; message?: string }, stamp: string | undefined | null, secret: string, now = Date.now()): Doubt | null {
  if (input.website) return { reason: 'A field that people cannot see was filled in.', robot: true }
  if ((input.message?.match(/https?:\/\//gi) ?? []).length > 2) return { reason: 'The message holds more than two links.', robot: true }
  if (!stamp) return { reason: 'The form came without its time stamp. This can happen on a weak connection.', robot: false }
  const at = verifyTime(secret, stamp)
  if (at === null) return { reason: 'The time stamp of the form is not one of ours. This happens to a form that was open when the key of the site was changed.', robot: false }
  if (now - at > 7 * 86_400_000) return { reason: 'The form was opened more than a week ago.', robot: false }
  if (now - at < 2000) return { reason: 'Sent within two seconds of opening the form.', robot: false }
  return null
}

/** Requests nobody was told about by mail, so the admin has to say it. A mail that is on its way for half an hour did not arrive either. */
export const notTold = (now = Date.now()): Where => ({
  or: [{ mail: { in: ['failed', 'many', 'off'] } }, { and: [{ mail: { equals: 'waiting' } }, { createdAt: { less_than: new Date(now - 30 * 60_000).toISOString() } }] }],
})
