import { andList } from './text'

/** The boutiques in the order the owner gave them, wherever they are listed. */
export const BOUTIQUES_IN_ORDER = ['sortOrder', 'createdAt']

/** Phone and WhatsApp links. Every number on the site goes through here, whoever typed it: the owner, staff or a visitor. */

/** Figures as 0 to 9, whatever the keyboard wrote, and none of the invisible marks that a contacts app copies along with a number. */
export const plain = (typed: unknown) => String(typed ?? '').normalize('NFKC').replace(/\p{Cf}/gu, '')
  .replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u0d66-\u0d6f]/g, (c) => String((c.charCodeAt(0) - (c > '\u0900' ? 6 : 0)) & 15))
export const figures = (typed: unknown) => plain(typed).replace(/\D/g, '')

/** Without the words around it, such as "Mob." or "(WhatsApp)". */
const alone = (typed: unknown) => plain(typed).replace(/^[^\d+]+|\D+$/g, '')
/** As far as one number goes. A word, a comma or a stroke between the figures means an extension or a second number. */
const first = (n: string) => n.match(/^\+?[\d\s().[\]\p{Pd}\u2212]*/u)![0]

/**
 * A number as it is dialled from anywhere: the country code first, figures only. Without a country code it is an Indian
 * number: ten figures beginning with 6 to 9, or any number with its area code after a 0. Null when that cannot be told,
 * or when it is not one number.
 */
export function fullNumber(typed?: string | null): string | null {
  const n = alone(typed), all = figures(n)
  if (first(n) !== n) return null
  // No country code begins with a zero, so "+0484" is meant as "0484". The zero in "+971 (0)50" is dialled only inside the country.
  const full = /^0[1-9]\d{9}$/.test(all) ? `91${all.slice(1)}`
    : /^(\+|00)/.test(n) ? figures(n.replace(/\(\s*0\s*\)/, '')).replace(/^0+/, '')
    : /^0?91\d{10,11}$/.test(all) ? all.replace(/^0/, '')
    : /^[6-9]\d{9}$/.test(all) ? `91${all}` : ''
  // Without its brackets that zero goes only where no number begins with one: India, the Emirates, Saudi Arabia, Britain. In Italy it belongs to the number.
  const bare = full.replace(/^(91|971|966|44)0+/, '$1')
  // In "+98470 86990" the 91 was forgotten, in "+974 5512 345" a figure. Of the countries whose code begins with 7, 8 or 9 only Korea, Myanmar, the Maldives, Lebanon, Yemen and Bhutan have numbers of ten figures in all.
  if (/^(?!82|95|96[017]|975)[789]\d{7,9}$/.test(bare)) return null
  return (bare.startsWith('91') ? /^91[1-9]\d{9}$/ : /^[1-9]\d{7,14}$/).test(bare) ? bare : null
}
/** Whether that is why a number was not taken: two of them, or one with an extension. */
export const moreThanOne = (typed: string) => figures(typed).length > 15 || Boolean(fullNumber(first(alone(typed))))

export const ONE_NUMBER = 'Write one number with its country code, for example +91 98765 43210.'
/** For a field that holds a WhatsApp number: true, or what to write instead. */
export const numberProblem = (v: unknown): true | string => (!v || fullNumber(String(v)) ? true : ONE_NUMBER)
/** The telephone of a boutique may also be a free Indian number, which is dialled as it is written. */
export const phoneProblem = (v: unknown): true | string => (/^(91)?18[06]0\d{6,7}$/.test(figures(v)) ? true : numberProblem(v))

export const tel = (typed: string) => { const full = fullNumber(typed); return `tel:${full ? `+${full}` : plain(typed).replace(/[^\d+]/g, '')}` }
/** An Indian mobile number in two halves, the way it is read out. */
export const readable = (phone: string) => phone.replace(/^\+91([6-9]\d{4})(\d{5})$/, '+91 $1 $2')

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
