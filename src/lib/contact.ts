import { andList } from './text'

/** Phone and WhatsApp links. In the admin a number is typed the way people say it, often without the country code. */

/**
 * A number as it is dialled from anywhere: the country code first, figures only. Without a country code it is an Indian
 * number: ten figures beginning with 6 to 9, or any number with its area code after a 0. Null when that cannot be told.
 */
export function fullNumber(typed?: string | null): string | null {
  const n = typed?.trim() ?? '', digits = n.replace(/\D/g, '')
  if (n.startsWith('+')) return digits.length >= 8 ? digits : null
  if (/^00[1-9]\d{7,}$/.test(digits)) return digits.slice(2)
  if (/^91[6-9]\d{9}$/.test(digits)) return digits
  return /^(0[1-9]|[6-9])\d{9}$/.test(digits) ? `91${digits.slice(-10)}` : null
}

/** For a field that holds a WhatsApp number: true, or what to write instead. */
export const numberProblem = (v: unknown): true | string => (!v || fullNumber(String(v)) ? true : 'Write the number with its country code, for example +91 98765 43210.')

export const tel = (typed: string) => { const full = fullNumber(typed); return `tel:${full ? `+${full}` : typed.replace(/[^\d+]/g, '')}` }

/** Opens a chat, with the first message written already when there is something to say. Null without a usable number. */
export const whatsapp = (typed?: string | null, message?: string | null) => { const full = fullNumber(typed); return full ? `https://wa.me/${full}${message ? `?text=${encodeURIComponent(message)}` : ''}` : null }

/** The first message about a piece: its name, and its page so that both sides look at the same thing. */
export const askAbout = (piece: string, address: string) => `Hello. I would like to ask about ${piece}: ${address}`

type Shop = { id: number | string; locality: string; whatsapp?: string | null }

/** Where the house can be written to on WhatsApp: each boutique with a number of its own, or else the one number of the house. */
export function chats(shops: Shop[], house?: string | null, message?: string | null) {
  const own = shops.flatMap((s) => { const href = whatsapp(s.whatsapp, message); return href ? [{ key: `w${s.id}`, label: `WhatsApp ${s.locality}`, href }] : [] })
  const one = whatsapp(house, message)
  return own.length ? own : one ? [{ key: 'w', label: 'WhatsApp', href: one }] : []
}

/** The towns of the boutiques, each named once: "Kochi and Calicut". Empty when there is no boutique to name. */
export const towns = (shops: { locality: string }[]) => andList([...new Set(shops.map((s) => s.locality))])
/** "at the boutiques in Kochi and Calicut", "at the boutique in Kochi". */
export const atTheBoutiques = (shops: { locality: string }[]) => (shops.length ? `at the ${shops.length === 1 ? 'boutique' : 'boutiques'} in ${towns(shops)}` : '')
