import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Where } from 'payload'
import { fullNumber, moreThanOne } from './contact'
import { IN_USE } from './marks'

export type EnquiryInput = Partial<Record<'name' | 'phone' | 'email' | 'boutique' | 'message' | 'context' | 'page' | 'piece', string>>
export type EnquiryData = { name: string; phone: string; phoneTyped?: string; email?: string; boutiqueChoice?: string; message?: string; context?: string; page?: string }
type Result = { ok: true; data: EnquiryData } | { ok: false; errors: Record<string, string> }

/** Said when a number cannot be dialled from anywhere: what is most often missing. */
export const CHECK_PHONE = 'Please check the phone number. Landlines in India start with 0, and numbers from abroad start with + and the country code.'
/** Said when a request is refused because it cannot be told from the machines. */
export const AMONG_ROBOTS = 'Very many automated requests came in today, and this one could not be told from them. It was not stored.'

/** The database takes no control characters, and nobody types them. */
const readable = (v: unknown) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim() : '')
const clean = (v: unknown, max: number) => readable(v).replace(/\s+/g, ' ').slice(0, max + 1)

/** Checks a request on the server. Only the fields a visitor may set are kept; anything else is dropped. */
export function validateEnquiry(input: EnquiryInput): Result {
  const errors: Record<string, string> = {}
  const name = clean(input.name, 120)
  const typed = clean(input.phone, 120).replace(/\p{Cf}/gu, '')
  const email = clean(input.email, 160)
  const message = readable(input.message)
  // The name is what staff press in the list to open a request, so there has to be something to see.
  if (!name.replace(/\p{DI}/gu, '').trim()) errors.name = 'Please give your name.'
  else if (name.length > 120) errors.name = 'That name is too long.'
  const number = fullNumber(typed), phone = `+${number}`
  if (!typed) errors.phone = 'Please give a phone or WhatsApp number.'
  else if (!number) errors.phone = moreThanOne(typed) ? 'Please give one phone number only, without an extension.' : CHECK_PHONE
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Please check the email address.'
  if (message.length > 4000) errors.message = `Please keep the message to 4,000 characters. It has ${message.length.toLocaleString('en-GB')} now.`
  if (Object.keys(errors).length) return { ok: false, errors }
  // When more than blanks, dashes and brackets had to go, staff can see what was typed.
  const same = typed.replace(/[\s().\p{Pd}]/gu, '') === phone
  return { ok: true, data: { name, phone, phoneTyped: same ? undefined : typed, email: email || undefined, boutiqueChoice: clean(input.boutique, 200) || undefined, message: message || undefined, context: clean(input.context, 160) || undefined, page: clean(input.page, 200) || undefined } }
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

/** Something unusual about a request, in words for staff. `robot` means that it is almost certainly not a person, and only then is it not mailed. */
export type Doubt = { reason: string; robot: boolean }

/**
 * Looks at how a form was sent. Nothing is thrown away because of it: a weak connection, a slow phone or a helpful
 * browser extension can each make a real request look unusual, so the request is stored with the reason beside it.
 * Only when very many requests from machines have come within a day is the next one of them refused, with the numbers to call.
 */
export function doubtAbout(input: { website?: string; message?: string }, stamp: string | undefined | null, secret: string, now = Date.now()): Doubt | null {
  if (input.website) return { reason: 'A field that people cannot see was filled in.', robot: true }
  if ((input.message?.match(/https?:\/\//gi) ?? []).length > 2) return { reason: 'The message holds more than two links. People also send them to show what they like.', robot: false }
  if (!stamp) return { reason: 'The form came without its time stamp. This can happen on a weak connection.', robot: false }
  const at = verifyTime(secret, stamp)
  if (at === null) return { reason: 'The time stamp of the form is not one of ours. This happens to a form that was open when the key of the site was changed.', robot: false }
  if (now - at > 7 * 86_400_000) return { reason: 'The form was opened more than a week ago.', robot: false }
  if (now - at < 2000) return { reason: 'Sent within two seconds of getting its time stamp. A phone that fills in the form by itself can do that, and so can a weak connection.', robot: false }
  return null
}

/** What became of a mail that has not gone out and does not go out within the next minutes. One that is on its way for half an hour did not arrive either. */
const NOT_SENT = ['failed', 'given-up', 'many', 'off', 'marked']
const longAgo = (now: number) => new Date(now - 30 * 60_000).toISOString()
const fresh: Where[] = [{ status: { equals: 'new' } }, IN_USE]
/** New requests nobody was told about by mail, so the admin has to say it. Written the way the lists of the admin take a filter. */
export const notTold = (now = Date.now()): Where => ({
  or: [{ and: [...fresh, { mail: { in: NOT_SENT } }] }, { and: [...fresh, { mail: { equals: 'waiting' } }, { createdAt: { less_than: longAgo(now) } }] }],
})
/** New requests that were not mailed because of how they came. They stand apart from the others; a remark alone, such as many links, does not hide a request. */
export const setApart: Where = { or: [{ and: [...fresh, { mail: { in: ['doubtful', 'many'] } }] }] }
/** Whether staff can send the mail about a request themselves. Also when it was held back because no person seemed to have written: they may see that one did. */
export const canBeMailed = ({ mail, createdAt }: { mail?: string | null; createdAt?: string }, now = Date.now()) => [...NOT_SENT, 'doubtful'].includes(mail ?? '') || (mail === 'waiting' && Boolean(createdAt && createdAt < longAgo(now)))
