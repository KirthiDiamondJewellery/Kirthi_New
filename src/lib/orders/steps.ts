import type { Actor, Deps, Said } from './contract'

/** Every step of an order (7.2). `input` has the names of the boxes there. It never throws for something a person can meet. Not built yet (builder B): each is refused, and nothing is changed. */
export const step = async (_deps: Deps, _orderId: number, _name: string, _input: Record<string, string>, _by: Actor): Promise<Said> => ({ ok: false, code: 'not-now' })
