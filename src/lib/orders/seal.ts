import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { Order } from './contract'
import { newToken } from './rules'

type Piece = { mode: Order['mode']; piece: number }
type Sealed = { token: string; from: string | null; paise: number; at: number; terms?: string }
/** A short sign of the terms that stood on the page. */
export const termsSign = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16)
/** The signature covers mode and piece too, which do not stand in the value itself. */
const sign = ({ mode, piece }: Piece, parts: string[], secret: string) => createHmac('sha256', secret).update(['v1', mode, piece, ...parts].join('|')).digest('hex')
/**
 * The hidden value of the form (section 9): which price and which terms the buyer saw and when, the address his order will get, and the
 * order he came from. So a second press, a reload, or "back and send again" always meets the same order, and nobody can
 * invent a price, an address or an origin.
 */
export const seal = (x: Piece & { token: string | null /* null: a new one is made */; from: string | null; paise: number; at: number; terms?: string /* termsSign */ }, secret: string): string => {
  const parts = [x.token ?? newToken(), x.from ?? '-', `${x.paise}`, `${x.at}`, ...(x.terms ? [x.terms] : [])]
  return ['v1', ...parts, sign(x, parts, secret)].join('.')
}
/** What we have sealed for this piece, in this mode. Null for anything else. How old it is decides whoever asks. */
export const open = (text: string, x: Piece, secret: string): Sealed | null => {
  const [, token, from, paise, at, terms, signature] = /^v1\.([0-9a-f]{40})\.([0-9a-f]{40}|-)\.(\d{1,15})\.(\d{13})(?:\.([0-9a-f]{16}))?\.([0-9a-f]{64})$/.exec(text) ?? []
  if (!signature || !timingSafeEqual(Buffer.from(signature), Buffer.from(sign(x, [token, from, paise, at, ...(terms ? [terms] : [])], secret)))) return null
  return { token, from: from === '-' ? null : from, paise: Number(paise), at: Number(at), ...(terms ? { terms } : {}) }
}
