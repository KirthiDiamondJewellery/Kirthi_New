import type { Keys, Razorpay } from './orders/contract'

/**
 * Talking to Razorpay (section 10); nothing else on the site knows its words. Not built yet (builder B). Until then every
 * question stays without an answer, so that nothing is ever decided, and no signature is believed.
 */
const silent = async () => ({ ok: false, why: 'silent' }) as const
export const razorpay = (_fetcher: typeof fetch, _keys: Keys): Razorpay => ({
  makeLink: silent, findLink: silent, readLink: silent, extendLink: silent, cancelLink: silent, paymentsOf: silent, readPayment: silent, paymentsBetween: silent, refundsOf: silent, readDispute: silent, disputesSince: silent,
})
/** What a buyer brings back from Razorpay, if its signature is right. */
export const checkReturn = (_query: URLSearchParams, _secret: string): { linkId: string; paymentId: string } | null => null
/** Whether Razorpay itself wrote this message. */
export const checkMessage = (_raw: string, _signature: string | null, _secret: string): boolean => false
