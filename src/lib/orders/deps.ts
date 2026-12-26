import type { Payload } from 'payload'
import { refresh } from '@/hooks/revalidate'
import { fault } from '../fault'
import { afterwards } from '../problems'
import { keysOf } from '../selling'
import type { Deps } from './contract'

/** What the steps of an order work with on the site itself: the clock, the keys at the host, Razorpay, the pages, and what is done once the answer is out. A test gives them others. */
export const depsNow = (payload: Payload): Deps => ({
  payload, now: () => new Date(), keys: keysOf(), fetcher: (...x) => fetch(...x),
  refresh: (what) => void (what === 'site' ? refresh() : refresh(`/shop/${what.piece}`)),
  // Nobody waits for this any more, so nobody would hear that it went wrong. The timer comes back to all of it.
  later: (work) => afterwards(() => work().catch((e) => payload.logger.error(fault(e), 'Something that is done after the answer has failed.'))),
})
