import type { Order } from './contract'

type Piece = { mode: Order['mode']; piece: number }
type Sealed = { token: string; from: string | null; paise: number; at: number }
/**
 * The hidden value of the form (section 9): which price the buyer saw and when, the address his order will get, and the
 * order he came from. Not built yet (builder B): the seal is empty, and none is taken for ours.
 */
export const seal = (_x: Piece & { token: string | null /* null: a new one is made */; from: string | null; paise: number; at: number }, _secret: string): string => ''
export const open = (_text: string, _x: Piece, _secret: string): Sealed | null => null
