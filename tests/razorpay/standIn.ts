import type { Payment } from '@/lib/orders/contract'

/** How Razorpay behaves for the moment. */
export type Mood = 'well' | 'silent' | 'busy' | 'answer-lost' | 'unknown-error' | 'wrong-key' | 'other-account' | 'html-200' | 'paid-but-list-empty' | 'change-in-progress' | 'refuses-links'
/** A message as it is posted to the site: the exact characters that were signed, and the headers. */
export type Message = { body: string; headers: Record<string, string> }
export type StandIn = {
  fetch: typeof fetch; listen: (port: number) => Promise<{ url: string; close: () => Promise<void> }>
  pay: (linkId: string, how: 'captured' | 'failed' | 'silent-bank' | 'authorized' | 'failed-then-good' | 'twice' | { amount: number } | { currency: string }) => Payment
  returnAddress: (linkId: string) => string // the signed way back
  deliver: (post: (m: Message) => Promise<Response>, plan: 'normal' | 'late' | 'doubled' | 'shuffled' | 'missing' | 'forged') => Promise<Response[]>
  refund: (paymentId: string, amount: number, status: 'pending' | 'processed' | 'failed') => void
  dispute: (paymentId: string, x: { status: string; phase?: string; respondBy?: number | null; deducted?: number }) => void
  mood: Mood; seen: { method: string; path: string; body: unknown }[]
}
const notYet = (): never => { throw new Error('The stand-in for Razorpay is not built yet (builder B).') }
/** Stands in for Razorpay in tests and in `verify` (27.1). Not built yet (builder B): whoever asks gets an error, never an answer that looks like one of Razorpay's. */
export const standIn = (_: { now: () => Date; keyId: string; keySecret: string; webhookSecret: string }): StandIn =>
  ({ fetch: async () => notYet(), listen: async () => notYet(), pay: notYet, returnAddress: notYet, deliver: async () => notYet(), refund: notYet, dispute: notYet, mood: 'silent', seen: [] })
