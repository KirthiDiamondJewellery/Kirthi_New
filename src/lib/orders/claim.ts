import type { Actor, Deps, Said } from './contract'

/** Every step on a piece in a boutique: sold, held, longer, given back (7.3). Not built yet (builder B): each is refused, and nothing is changed. */
export const claim = async (_deps: Deps, _pieceId: number, _name: string, _input: Record<string, string>, _by: Actor): Promise<Said> => ({ ok: false, code: 'not-now' })
