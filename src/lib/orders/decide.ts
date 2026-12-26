import type { Around, Order, Seen, Verdict } from './contract'

/** What a payment means (11.3); no other file decides that. Not built yet (builder B): it is never known, so everything stays as it is. */
export const decide = (_o: Order, _seen: Seen, _x: Around): Verdict => ({ do: 'unknown' })
