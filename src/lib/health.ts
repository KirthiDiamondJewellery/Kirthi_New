import config from '@payload-config'
import { getPayload, handleEndpoints, type Payload, type PayloadRequest, type Where } from 'payload'
import { fileOrStaff } from '@/access'
import { IN_USE } from './marks'
import type { Kept } from './orders/contract'
import { afterwards, catchUp, failedHere } from './problems'
import { KV, place } from './selling'
import { ago, timedCallsLate } from './timedCall'

/** One word for each part of the site's work. When the database does not answer, nothing is known about the others. `orders` is there only when the timer of online buying does not do its work. */
export type Health = { ok: boolean; database: 'ok' | 'read-only' | 'down'; signIn?: 'ok' | 'down'; requests?: 'ok' | 'lost'; mail?: 'ok' | 'stuck'; photographs?: 'ok' | 'down'; timed?: 'ok' | 'late'; orders?: 'did not run' | 'could not finish' }
const MINUTE = 60_000, HOUR = 60 * MINUTE

async function within<T>(ms: number, work: Promise<T>): Promise<T> {
  return Promise.race([work, new Promise<never>((_, no) => { setTimeout(() => no(new Error('No answer')), ms).unref() })])
}

/** Some hosts of databases let nobody write any more when the disk is nearly full. Everything can be read then, and nothing works. */
const takesNothingNew = async (payload: Payload) => (await payload.db.pool.query('SHOW transaction_read_only')).rows[0].transaction_read_only === 'on'

/** Whether one of these went wrong for somebody within the last hour, here or in another running copy of the site. */
async function failed(payload: Payload, ...pages: string[]) {
  return pages.some((p) => failedHere(p, Date.now() - HOUR)) || (await payload.count({ collection: 'problems', where: { and: [{ page: { in: pages } }, { lastAt: { greater_than: ago(HOUR) } }] } })).totalDocs > 0
}
/** Where a sign-in can fail: at the password, and at what follows it when a second step is asked for. */
const SIGN_IN = ['/api/users/login', '/api/users/second-step', '/api/users/second-step/set-up']

/** New requests whose mail is an hour late: the mail server does not take it, and the house may not know that somebody has written. */
const mailStuck = async (payload: Payload) =>
  (await payload.count({ collection: 'enquiries', where: { and: [{ status: { equals: 'new' } }, IN_USE, { mail: { not_in: ['sent', 'off', 'doubtful', 'many', 'marked'] } }, { createdAt: { less_than: ago(HOUR) } }, { createdAt: { greater_than: ago(72 * HOUR) } }] } })).totalDocs > 0

/**
 * The timer of online buying comes every ten minutes (src/lib/orders/tidy.ts). It cannot ring its own alarm when it is dead,
 * and nobody reads another one while Razorpay is silent. While nothing can be bought for real nobody waits for it. Whether
 * the shop has closed itself does not matter here: whoever has ordered before that still has to be looked after.
 */
async function ordersLate(payload: Payload): Promise<Health['orders']> {
  if (place(process.env) !== 'live' || !(await payload.findGlobal({ slug: 'selling', depth: 0, select: { on: true } })).on) return undefined
  const last = await payload.kv.get<Kept['tidy']>(KV.tidy), old = (at?: string) => !at || at < ago(HOUR)
  return old(last?.startedAt) ? 'did not run' : old(last?.wholeAt) ? 'could not finish' : undefined
}

let seen: { until: number; ok: boolean } | null = null
/** The newest photograph that visitors may see is asked for as a visitor would, at its own address and to the last byte: every five minutes, or until it is there again. */
async function photographsShown(payload: Payload): Promise<boolean> {
  if (seen && Date.now() < seen.until) return seen.ok
  const open = fileOrStaff({ req: {} as PayloadRequest, isReadingStaticFile: true }) as Where
  const newest = (await payload.find({ collection: 'media', where: { and: [open, { mimeType: { contains: 'image/' } }] }, sort: '-createdAt', limit: 1, depth: 0 })).docs[0]
  const ask = async (name: string) => { const r = await handleEndpoints({ config, request: new Request(`http://localhost/api/media/file/${encodeURIComponent(name)}`) }); return r.status === 200 && (await r.arrayBuffer()).byteLength > 0 }
  const ok = !newest || (await within(3000, ask(newest.sizes?.thumb?.filename ?? newest.filename!)).catch(() => false))
  seen = { until: ok ? Date.now() + 5 * MINUTE : 0, ok }
  return ok
}

async function look(): Promise<Health> {
  try {
    const payload = await within(4000, getPayload({ config }))
    const [readOnly, signIn, requests, mail, photographs, late, orders] = await within(4000, Promise.all([takesNothingNew(payload), failed(payload, ...SIGN_IN), failed(payload, '/enquire'), mailStuck(payload), photographsShown(payload), timedCallsLate(payload), ordersLate(payload)]))
    afterwards(catchUp)
    return {
      ok: !readOnly && !signIn && !requests && !mail && photographs && !late && !orders,
      database: readOnly ? 'read-only' : 'ok', signIn: signIn ? 'down' : 'ok', requests: requests ? 'lost' : 'ok', mail: mail ? 'stuck' : 'ok', photographs: photographs ? 'ok' : 'down', timed: late ? 'late' : 'ok', ...(orders ? { orders } : {}),
    }
  } catch {
    return { ok: false, database: 'down' }
  }
}

let last: { at: number; answer: Promise<Health> } | null = null
/**
 * Whether the site can do its work. Asked by a service outside every few minutes, and by anybody else: so each running
 * copy of the site looks at most once in ten seconds, however often it is asked.
 */
export function health(): Promise<Health> {
  if (!last || Date.now() - last.at > 10_000) last = { at: Date.now(), answer: look() }
  return last.answer
}
/** For tests. */
export const forget = () => { last = null; seen = null }
