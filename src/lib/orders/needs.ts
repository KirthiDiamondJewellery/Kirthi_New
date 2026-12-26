import type { Need, OrderNow, Site } from './contract'

/** What staff have to do for this order next, the most urgent first (15.2). Not built yet (builder D): it cannot be said, and that is what it says. */
export const needs = (_x: OrderNow, _site: Site): Need[] => [{ text: 'What this order needs next cannot be said here yet.', level: 'info' }]
