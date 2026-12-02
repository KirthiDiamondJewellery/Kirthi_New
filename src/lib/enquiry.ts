import { createHmac, timingSafeEqual } from 'node:crypto'

export type EnquiryInput = Partial<Record<'name' | 'phone' | 'email' | 'boutique' | 'message' | 'context' | 'page' | 'piece', string>>
export type EnquiryData = { name: string; phone: string; email?: string; boutiqueChoice?: string; message?: string; context?: string; page?: string }
type Result = { ok: true; data: EnquiryData } | { ok: false; errors: Record<string, string> }

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max + 1) : '')

/** Checks a request on the server. Only the fields a visitor may set are kept; anything else is dropped. */
export function validateEnquiry(input: EnquiryInput): Result {
  const errors: Record<string, string> = {}
  const name = clean(input.name, 120)
  const rawPhone = clean(input.phone, 40)
  const email = clean(input.email, 160)
  const message = typeof input.message === 'string' ? input.message.trim() : ''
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
  const want = createHmac('sha256', secret).update(at).digest('hex').slice(0, 32)
  return sig.length === want.length && timingSafeEqual(Buffer.from(sig), Buffer.from(want)) ? Number(at) : null
}

/** Returns why a submission looks automated, or null. Spam is dropped quietly: the sender sees the same thanks. */
export function looksLikeSpam(input: { website?: string; message?: string }, stamp: string | undefined | null, secret: string): string | null {
  if (input.website) return 'hidden field filled'
  if (!stamp) return 'no time stamp'
  const at = verifyTime(secret, stamp)
  if (at === null) return 'bad time stamp'
  const age = Date.now() - at
  if (age < 2000) return 'sent too quickly'
  if (age > 24 * 3600_000) return 'form too old'
  if ((input.message?.match(/https?:\/\//gi) ?? []).length > 2) return 'too many links'
  return null
}
