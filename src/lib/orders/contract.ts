import type { CollectionAfterChangeHook, CollectionBeforeChangeHook, Payload, PayloadHandler, PayloadRequest, Where } from 'payload'
import type { Role } from '@/access'
import type { Boutique, Complaint, Enquiry, Fact as Facts, GoldRate, Order, OrderEvent, Piece, Selling, SiteSetting } from '@/payload-types'

/**
 * Every type that the parts of online buying share, whoever writes them. Types only: a page, a mail and a screen of the
 * admin may all import this without bringing any code along. The numbers in brackets are the sections of the document.
 */
export type { Boutique, Complaint, Enquiry, Facts, GoldRate, Order, OrderEvent, Piece, Selling, SiteSetting }
export type State = Order['state']
export type Mode = Order['mode']

// ---- The shop and what sentences need to know (4.1, 6.2) ----
/** `test` is a trial: only where the site has Razorpay's keys for trials. Everywhere else a new row is `live`, also without any key. */
export type Shop = { state: 'closed' | 'test' | 'live'; mode: Mode; missing: string[]; warnings: string[]; pause: { at: string; text: string } | null; s: Selling }
/** `house` are the site settings: its name, its e-mail address, and who answers complaints. */
export type Site = { s: Selling; house: SiteSetting; facts: Facts; boutiques: Boutique[]; url: string; now: Date }
export type Keys = { id: string; secret: string; webhook: string; api: string }
/** What stands in `payload.kv` under each name of `KV` in src/lib/selling.ts (4.1, 10.2, 12.3, 15.6). */
export type Kept = {
  pause: NonNullable<Shop['pause']>; refusals: { n: number }; number: string /* "W2627-0042" */
  /** The last run of the timer. `left`: what it had to give up. `wholeAt`: when it last had to give up nothing. `pagesAt`: since when pages are not made new yet. `booksOn`: the day, in India, of the last comparison with Razorpay. */
  tidy: { startedAt: string; finishedAt?: string; left?: string[]; wholeAt?: string; pagesAt?: string; booksOn?: string }
}

// ---- Codes ----
/** What a step answers: its own name when it worked, or why it did not. `said()` has a sentence for each. */
export type SaidCode =
  | 'place' | 'change' | 'link' | 'look' | 'more-time' | 'again' | 'cancel' | 'end' | 'by-transfer' | 'paid-by-transfer' | 'pay' | 'expire'
  | 'take' | 'show-pan' | 'pan-ok' | 'pan-ask' | 'pan' | 'correct' | 'begin' | 'told' | 'pack' | 'send' | 'ready' | 'came-back' | 'deliver' | 'proof' | 'arrived' | 'new-date'
  | 'cancel-wish' | 'end-paid' | 'here' | 'stands-again' | 'part-ok' | 'return-wanted' | 'keeps' | 'repair-in' | 'take-back' | 'refunded-otherwise' | 'paper' | 'back-on-sale' | 'resend' | 'note' | 'done'
  | 'sold' | 'hold' | 'sold-to-client' | 'still-here' | 'longer' | 'end-hold' | 'hide'
  | 'moved' /* `change` with another e-mail address: the order has a new secret address, and the first link no longer works */
  | Refusal
/** The refusals of 7.5. */
export type Refusal =
  | 'changed-meanwhile' | 'not-now' | 'missing' | 'pan-wrong' | 'under-way' | 'money-gone' | 'no-answer' | 'too-early' | 'answer-first' | 'stop-parcel'
  | 'buyer-paying' | 'not-extended' | 'in-dispute' | 'refund-runs' | 'old-address' | 'fault'
/** The alarms of 12.4. */
export type AlarmCode =
  | 'dispute' | 'wrong-amount' | 'not-taken' | 'not-collected' | 'two-payments' | 'money-back' | 'refund-failed' | 'refund-late' | 'paid-back' | 'paid-back-twice' | 'cancel-wish' | 'return' | 'wish'
  | 'parcel-missing' | 'unknown-money' | 'bank-waiting' | 'no-answer' | 'key-refused' | 'no-links' | 'closed-itself' | 'signature' | 'many-holds' | 'messages-off'
/** The sentences of 13.1 that stand in several places, and `next`, what happens after payment (13.7). */
export type TextName =
  | 'ways' | 'seller' | 'pan' | 'hold' | 'by' | 'refund' | 'bank' | 'parcel' | 'mind' | 'fault' | 'late' | 'never' | 'accepted' | 'waits' | 'too late' | 'run out' | 'ended' | 'begun' | 'cancelled'
  | 'returning' | 'repair' | 'held' | 'next'

// ---- One order (6.2) ----
export type Actor = { kind: 'buyer' } | { kind: 'site' } | { kind: 'staff'; id: number; name: string; role: Role }
/** `with` fills in the sentence of a refusal: see `said()`. */
export type Said = { ok: true; order: Order; code: SaidCode } | { ok: false; code: SaidCode; with?: Record<string, string> }
export type Need = { text: string; level: 'urgent' | 'today' | 'info'; step?: string }
/**
 * What a line of the trail says beyond its words (6.3, 14.1). One part writes it and another reads it, so what a page, a mail
 * or a screen needs has its name here. A box of a step that has no place in the row keeps the name it has there (7.2):
 * `declared`, `seal`, `tookIt`, `card`. Never a name, a phone number, an e-mail address, a card or an account out of a message.
 */
export type Ids = {
  how?: 'phone' | 'whatsapp' | 'email'                         // in which way the house has told the buyer
  why?: 'sold' | 'off' | 'let-go' | Order['returnWhy']         // late money that cannot be used, as `text('too late')` wants it; or why a piece comes back
  was?: string                                                 // the promised day before a new one (ISO)
  amount?: number; bankRef?: string                            // whole paise, and what the bank calls a transfer
  started?: number                                             // what of a second payment is on its way back or has gone back
  alarm?: AlarmCode                                            // which one the mail `house-alarm` is about; the rest as in the line of the alarm
  link?: string; payment?: string; refund?: string; dispute?: string; phase?: string; respondBy?: number | null   // at Razorpay, as in `Payment` and `Dispute`
  code?: string; text?: string                                 // what Razorpay has refused, as in `Answer`
  missing?: string[]; count?: number                           // what has closed the shop; how many pieces are held at once
  [more: string]: unknown
}
export type NewEvent = {
  order?: number; complaint?: number; kind: OrderEvent['kind']; what: string; byWhom?: string; by?: number; text?: string; ids?: Ids; key?: string; to?: 'buyer' | 'house'; at?: string; dueAt?: string; doneAt?: string
}
export type Lock = { order: number; state: State; until: Date | null /* holdUntil */; byTransfer: boolean; attempt: Order['attempt'] }
export type OrderNow = {
  order: Order /* with its secret fields */
  events: OrderEvent[] /* newest first */
  lock: Lock | null /* who has the piece now, this order included */
  next: Order | null /* the order that a client's hold has become */
}
export type PieceCopy = {
  id: number; name: string; slug: string; reference: string | null; category: string | null
  image: { url: string; alt: string; width: number; height: number } | null
  metal: string | null; purity: string | null /* "18 carat (750)" */; goldWeight: number | null; netWeight: number | null; grossWeight: number | null
  dimensions: string | null; size: string | null; ringInside: number | null; stones: string[] /* one finished line each */; certificate: string | null /* "GIA 2141…" */
  hallmark: 'huid' | 'exempt' | 'before-delivery' | 'no-gold'; days: number; madeToOrder: boolean; liesAt: number | null
}
/** All of it in whole paise. */
export type PriceCopy = {
  total: number; lines: { label: string; paise: number }[] /* before GST */; taxable: number; gst: number; gstPercent: number
  fixed: boolean; gold: null | { weight: number; purity: string; perGram: number /* paise */; rateDate: string; readAt: string | null; source: string | null }
}
/** What a buyer has agreed to: the text itself, the day it was last changed, and the moment of the tick. */
export type Terms = { text: string; changed: string; agreedAt: string }
export type Deps = {
  payload: Payload; now: () => Date; keys: Keys | null
  fetcher: typeof fetch                                  // for Razorpay only
  refresh: (what: 'site' | { piece: string }) => void    // 16.1
  later: (work: () => Promise<void>) => void             // after() on the site; done at once in tests
}

// ---- Writing (6.4) ----
export type Where1 = { id: number; state: State | State[]; and?: Where[] }
export type T = {
  make: (data: Partial<Order>) => Promise<Order>                              // a new row
  move: (where: Where1, data: Partial<Order>) => Promise<Order>               // the row must still be as expected, or all is undone
  also: (where: Where1, data: Partial<Order>) => Promise<Order | null>        // a neighbour: if it is not as expected, nothing happens to it
  write: (event: NewEvent) => Promise<void>
  /** Ends open alarms (12.4): one of them by its number, or all of these kinds on this order. `order: null` means those that belong to no order. Says whether there was one. */
  close: (alarms: { id: number } | { order: number | null; codes: AlarmCode[] }) => Promise<boolean>
  /** Before anything is written: nobody else does anything with these things until this is over, and then it is looked once more whether there is still room. If not, all is undone. */
  alone: (things: string[], room: (req: PayloadRequest) => Promise<boolean>) => Promise<void>
}
/** One step of an order (7.2) or on a piece (7.3): who may press it, from which states, and where it leads. `to: null` leaves the state as it is. `here`: the money is looked at first (11.4). */
export type StepRule = { step: string; who: ('buyer' | 'everybody' | 'staff' | 'owner' | 'site')[]; from: State[]; to: State | null; here?: (o: Order) => boolean }

// ---- The price (8) and the form (9) ----
export type Why = 'sold' | 'held' | 'closed' | 'enquiry' | 'no-rate' | 'rate-held' | 'incomplete' | 'above-limit'
export type Way = 'courier' | 'collect'
export type Quote = {
  price: PriceCopy | null; needsPan: boolean
  why: Why | null /* null: it can be bought now */
  gaps: string[] /* sentences for the admin, also before the shop is open */
  until: Date | null /* held: until when; null when no time can be given */
  ways: Way[]; byTransfer: boolean
}
export type FormState = { values: Record<string, string>; errors: Record<string, string>; form: string | null /* sentence above the form */; quote: Quote | null; seal: string | null; n: number /* grows with every answer, for the key of the select */ }

// ---- Razorpay (10, 11): only razorpay.ts knows its words, only decide.ts says what a payment means ----
export type Answer<V> = { ok: true; value: V } | { ok: false; why: 'refused' | 'key' | 'silent'; code?: string; text?: string }
export type Link = { id: string; url: string; status: 'created' | 'partially_paid' | 'paid' | 'expired' | 'cancelled'; amount: number; orderId: string | null; payments: string[] /* ids */; expireBy: number }
export type Payment = { id: string; orderId: string | null; amount: number; currency: string; status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed'; method: string | null; refunded: number /* amount_refunded */; reference: string | null /* notes.order */; at: number /* created_at in ms */ }
export type Refund = { id: string; amount: number; status: 'pending' | 'processed' | 'failed'; at: number }
export type Dispute = { id: string; paymentId: string; amount: number; deducted: number; status: 'open' | 'under_review' | 'won' | 'lost' | 'closed'; phase: string; respondBy: number | null }
export type Razorpay = {
  makeLink(order: Order, site: string): Promise<Answer<Link>>; findLink(reference: string): Promise<Answer<Link | null>>; readLink(id: string): Promise<Answer<Link>>
  extendLink(id: string, until: Date): Promise<Answer<Link>>; cancelLink(id: string): Promise<Answer<Link>>
  paymentsOf(rzpOrderId: string): Promise<Answer<Payment[]>>; readPayment(id: string): Promise<Answer<Payment>>; paymentsBetween(from: Date, to: Date): Promise<Answer<Payment[]>>
  refundsOf(paymentId: string): Promise<Answer<Refund[]>>; readDispute(id: string): Promise<Answer<Dispute>>; disputesSince(from: Date): Promise<Answer<Dispute[]>>
}
export type By = NonNullable<Order['settledBy']>
export type Seen = { link: Link | null /* null: never made, and the search by reference found none */; payments: Payment[] }
export type Around = {
  now: Date
  end: 'expired' | 'cancelled' | null                 // somebody wants the order to end now (steps `again`, `cancel`)
  lock: 'free' | 'own' | 'unpaid' | 'gone'            // who has the piece, if not this order: nobody; the same buyer's unpaid order or hold; a stranger who can still pay; paid, sold, held for a client, not back on sale
  sellable: boolean                                   // the piece is published, online and not by enquiry
}
export type Verdict =
  | { do: 'pay'; payment: Payment; swap: boolean } | { do: 'late' | 'wrong' | 'taken' | 'wait-for-lock'; payment: Payment }
  | { do: 'second'; payments: Payment[] } | { do: 'end'; as: 'expired' | 'cancelled' } | { do: 'wait' | 'failed' | 'open' | 'unknown' | 'nothing' }

// ---- Mails (14.1) ----
export type MailKind =
  | 'waiting' | 'transfer' | 'paid' | 'too-late' | 'money-waits' | 'time-over' | 'pan-again' | 'hello' | 'work-begun' | 'sent' | 'ready' | 'arrived-ask' | 'delivered'
  | 'new-date' | 'late' | 'ended' | 'cancelled' | 'stands-again' | 'return-noted' | 'keeps' | 'repair-in' | 'taken-back' | 'refunded' | 'client-hold' | 'added' | 'details-changed' | 'complaint' | 'complaint-answer'
  | 'house-order' | 'house-refund' | 'house-alarm' | 'house-daily' | 'house-complaint' | 'house-proof'
export type MailContext = Site & { order?: Order; complaint?: Complaint; event: OrderEvent; open?: OrderEvent[] /* its open alarms */; orders?: OrderNow[] /* for `house-daily`: `openOrders()` */ }

// ---- What the tables of src/collections/shop.ts call in files of others ----
export type NewComplaint = CollectionBeforeChangeHook<Complaint>
export type ComplaintChanged = CollectionAfterChangeHook<Complaint>
export type StaffEndpoint = PayloadHandler
