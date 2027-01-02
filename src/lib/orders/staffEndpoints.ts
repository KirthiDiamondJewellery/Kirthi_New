import { randomInt } from 'node:crypto'
import { Forbidden, NotFound, type Payload, type PayloadRequest } from 'payload'
import { takeOffTheSite } from '@/hooks/pieces'
import { signTime, verifyTime } from '@/lib/enquiry'
import { fault } from '@/lib/fault'
import { sendMail } from '@/lib/mailFoot'
import { KV, mailServer, modeNow, resumeShop, siteNow } from '@/lib/selling'
import { books } from './books'
import { claim } from './claim'
import type { AlarmCode, MailContext, OrderEvent, Said, SaidCode, StaffEndpoint } from './contract'
import { depsNow } from './deps'
import { readForm } from './form'
import { mailFor, toHouse } from './mails'
import { BORN, opened, PAN, panPage } from './panPage'
import { can, canClaim, DONE_BY_HAND, holderOf, orderNow, together } from './rules'
import { said } from './said'
import { askPiece, labelled, type More, saidOf, staffOf } from './staffSteps'
import { step } from './steps'
import { tidy } from './tidy'

/**
 * The four addresses behind the buttons of staff (15.7). Each takes a form of our own pages alone: of a request from another
 * site Payload does not take the login cookie, so nobody is signed in there. The configuration imports this file, so it must
 * not import the configuration (src/lib/cms.ts does): `req.payload` is there.
 */
const ORDERS = '/admin/collections/orders', CHECK = '/admin/globals/selling/check', FIRST = '/admin'

/** Who has pressed, and what came along. Whoever looks after texts has nothing to do with orders, only with the piece in front of him. */
async function pressed(req: PayloadRequest, everybody = false) {
  const who = staffOf(req.user)
  if (!who || (who.role === 'contributor' && !everybody)) throw new Forbidden(req.t)
  const form = await req.formData?.().catch(() => null), { do: name = '', from, ...input } = form ? readForm(form) : {}
  return { who, name, input, from }
}
/** Back to the screen. Its address says which step it was, and never what was typed. A script gets that address, or the sentence when nothing has changed and what was typed is to stay. */
function back(req: PayloadRequest, page: string, said: string, stays: string | null, more: Record<string, string> = {}): Response {
  const to = page === FIRST ? page : `${page}?${new URLSearchParams({ said, ...more })}`
  if (!req.headers.get('accept')?.includes('application/json')) return new Response(null, { status: 303, headers: { location: to } })
  return Response.json(stays ? { says: stays } : { to })
}
/** After every other answer the screen is no longer true and comes anew. */
const STAYS: SaidCode[] = ['missing', 'pan-wrong', 'under-way', 'no-answer', 'too-early', 'answer-first', 'not-extended', 'fault']

/** One step on an order. `show-pan` answers with the PAN itself. */
export const orderStep: StaffEndpoint = async (req) => {
  const { who, name, input } = await pressed(req), { payload } = req, id = Number(req.routeParams?.id)
  const [x, site] = await Promise.all([orderNow(payload, { id }), siteNow(payload, new Date())])
  if (!x) throw new NotFound(req.t)
  const may = can(x, name, who, site)
  let answer: Said = may === true ? await step(depsNow(payload), id, name, input, who) : { ok: false, code: may }
  if (answer.ok && name === 'show-pan') {
    // Nobody sees a PAN unless it is written down who has opened it.
    const now = await orderNow(payload, { id }), read = (sealed: string) => payload.decrypt(sealed)
    if (now?.events.some((e) => e.kind === 'shown' && e.by === who.id && !x.events.some((old) => old.id === e.id))) return panPage({ order: now.order, site, pan: opened(read, now.order.panSealed, PAN), born: opened(read, now.order.dobSealed, BORN) })
    answer = { ok: false, code: 'fault' }
  }
  const more: More = answer.ok ? (name === 'correct' && answer.order.stateCode !== x.order.stateCode ? { state: '1' } : {}) : answer.with?.fields ? { step: name, fields: answer.with.fields } : {}
  return back(req, `${ORDERS}/${id}`, answer.code, STAYS.includes(answer.code) ? saidOf(answer.code, x, site, more) : null, more)
}

/** One step on a piece, for everybody who is signed in, as far as `canClaim` allows it. */
export const pieceNow: StaffEndpoint = async (req) => {
  const { who, name, input: { holder: seen, ...input }, from } = await pressed(req, true), { payload } = req, id = Number(req.routeParams?.id)
  const piece = await payload.findByID({ collection: 'pieces', id, depth: 0, draft: true, select: { availability: true }, disableErrors: true })
  if (!piece) throw new NotFound(req.t)
  // Whether a client has to give a PAN is not for everybody to say.
  if (who.role === 'contributor') delete input.proof
  // What is made to order can be ordered again and again, so nobody holds it.
  const holder = await holderOf(payload, id, modeNow()), may = piece.availability === 'made-to-order' && ['sold', 'hold'].includes(name) ? 'not-now' : seen && holder && seen !== String(holder.id) ? 'changed-meanwhile' : canClaim(holder, name, who, new Date())
  let answer: { ok: boolean; code: SaidCode; with?: Record<string, string> }
  if (may !== true) answer = { ok: false, code: may }
  else if (name === 'hide') { await takeOffTheSite(req, id); answer = { ok: true, code: name } }
  // Whoever has the lock gives it back, whether it was sold online or in a boutique.
  else answer = await (name === 'back-on-sale' ? step(depsNow(payload), holder!.id, name, input, who) : claim(depsNow(payload), id, name, input, who))
  const fields = !answer.ok && answer.with?.fields, asks = askPiece(name, { holder, site: await siteNow(payload, new Date()), needsPan: true, staff: true })
  // Back to where the button stood: the first screen, the screen of the hold, or the tab of the piece.
  const page = answer.ok && from === 'first' ? FIRST : from === 'order' && holder && who.role !== 'contributor' ? `${ORDERS}/${holder.id}` : `/admin/collections/pieces/${id}/now`
  return back(req, page, answer.code, STAYS.includes(answer.code) ? said(answer.code, 'staff', holder, fields ? { fields: labelled(asks, fields) } : {}) : null, fields ? { step: name, fields } : {})
}

// ---- The tab "Check" of the settings, and what the first screen says of the shop ----
/** What the tab says after its buttons. Those that begin with "no-" leave everything as it was. */
export const CHECKED = {
  sent: 'A mail with a code is on its way. When it has arrived, type the code below.',
  proven: 'The site can send mail. This is noted.',
  tidy: 'Done. What has come of it stands below.', books: 'Done. What was found stands below.',
  resume: 'Noted. The top of this page says whether online buying is open now.',
  number: 'Noted.', done: 'The line is gone.',
  'no-server': 'The site cannot send mail yet. The mail server is entered at the host, not here.',
  'no-address': 'There is no address to send it to. Enter one under “New orders and alarms go to”, or in the site settings.',
  'no-mail': 'The mail server did not take the mail. Whoever looks after the site finds the reason in the log.',
  'no-code': 'This is not the code, or it is older than one hour. Please look again, or send another test mail.',
  'no-number': 'The number of an order looks like W2627-0042. Please look again.',
  'no-line': 'This has changed in the meantime. Please look again.',
  'no-step': 'This step is not possible now.',
} as const
export type Checked = keyof typeof CHECKED
const answer = (req: PayloadRequest, code: Checked, more?: Record<string, string>, page = CHECK) => back(req, page, code, code.startsWith('no-') ? CHECKED[code] : null, more)

const HOUR = 3600_000
/** The code is signed together with the time and the mail server it went through, and only the signature goes to the browser. */
const proofKey = (payload: Payload, code: string) => `${payload.secret}:proof:${mailServer()}:${code}`
/** A test mail with a code, and the code typed in: only then is it certain that mail arrives, and not only that it is sent. */
export const sellingProof: StaffEndpoint = async (req) => {
  const { name, input } = await pressed(req), { payload } = req
  if (name === 'confirm') {
    const at = verifyTime(proofKey(payload, (input.code ?? '').replace(/\D/g, '')), input.stamp)
    if (!at || Date.now() - at > HOUR) return answer(req, 'no-code', /^\d+\.[0-9a-f]{32}$/.test(input.stamp ?? '') ? { stamp: input.stamp } : {})
    await payload.updateGlobal({ slug: 'selling', data: { mailProvenAt: new Date().toISOString(), mailProvenFor: mailServer() }, overrideAccess: true, context: { internal: true } })
    return answer(req, 'proven')
  }
  if (name !== 'send') return answer(req, 'no-step')
  const code = String(randomInt(1_000_000)).padStart(6, '0'), c: MailContext = { ...(await siteNow(payload, new Date())), event: { ids: { code } } as unknown as OrderEvent }, to = toHouse('house-proof', c)
  if (!process.env.SMTP_HOST) return answer(req, 'no-server')
  if (!to.length) return answer(req, 'no-address')
  try {
    for (const one of to) await sendMail(payload, { to: one, ...mailFor('house-proof', c)! })
  } catch (e) {
    payload.logger.error(fault(e), 'The test mail could not be sent.')
    return answer(req, 'no-mail')
  }
  return answer(req, 'sent', { stamp: signTime(proofKey(payload, code)) })
}

/** What the last run by hand has done, and what the last comparison has found, for whoever opens the tab afterwards. */
export const RAN = 'shop:ran'
export type Ran = { tidy?: { at: string; done: Record<string, number>; left: string[] }; books?: { at: string; days: number; seen: number; odd: string[] } }
const LONGEST = 60
export const sellingRun: StaffEndpoint = async (req) => {
  const { who, name, input, from } = await pressed(req), { payload } = req, at = new Date().toISOString()
  const keep = async (ran: Ran) => payload.kv.set(RAN, { ...(await payload.kv.get<Ran>(RAN)), ...ran })
  switch (name) {
    case 'tidy': await keep({ tidy: { at, ...(await tidy(depsNow(payload))) } }); return answer(req, 'tidy')
    case 'books': {
      const days = Math.min(LONGEST, Math.max(1, Math.round(Number(input.days)) || 7))
      await keep({ books: { at, days, ...(await books(depsNow(payload), days)) } })
      return answer(req, 'books')
    }
    case 'resume': await resumeShop(payload); return answer(req, 'resume', {}, from === 'first' ? FIRST : CHECK)
    // After a backup was restored the site would count again from a number that a buyer has on his papers.
    case 'number': {
      const number = (input.number ?? '').trim().toUpperCase()
      if (who.role !== 'owner') throw new Forbidden(req.t)
      if (number && !/^(W|TEST)\d{4}-\d{4,}$/.test(number)) return answer(req, 'no-number')
      await (number ? payload.kv.set(KV.number, number) : payload.kv.delete(KV.number))
      return answer(req, 'number')
    }
    // An alarm that belongs to no order. Those of an order are closed on its own screen.
    case 'done': {
      const id = Number(input.alarm), line = Number.isInteger(id) && id > 0 && id < 2 ** 31 ? await payload.findByID({ collection: 'order-events', id, depth: 0, disableErrors: true }) : null
      const closed = line?.kind === 'alarm' && !line.order && DONE_BY_HAND.includes(line.what as AlarmCode) && (await together(payload, (t) => t.close({ id })))
      return answer(req, closed ? 'done' : 'no-line', {}, from === 'first' ? FIRST : CHECK)
    }
  }
  return answer(req, 'no-step')
}
