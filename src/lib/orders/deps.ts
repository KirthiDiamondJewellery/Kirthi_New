import type { Payload } from 'payload'
import type { Deps } from './contract'

/** Not built yet (builder B). The real ones: `keysOf()`, `fetch`, the clock, `refresh()` and Next's `after()`. Until then Razorpay is asked nothing, no page is made new, and nothing is done later. */
export const depsNow = (payload: Payload): Deps => ({ payload, now: () => new Date(), keys: null, fetcher: () => Promise.reject(new Error('Not built yet.')), refresh: () => {}, later: () => {} })
