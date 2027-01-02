import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Actor, MailContext, MailKind, OrderEvent } from '@/lib/orders/contract'
import { raise, sendDue } from '@/lib/orders/events'
import { moveOrder, orderNow, together } from '@/lib/orders/rules'
import { settle } from '@/lib/orders/settle'
import { step } from '@/lib/orders/steps'
import { mailSink } from '../mail/sink'
import { DAY, HOUR, MINUTE, shopOpen, type World } from '../shopOpen'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
/** The words belong to somebody else. Here a mail says what it is about, and which are no longer true. */
const untrue = vi.hoisted(() => new Set<string>())
vi.mock('@/lib/orders/mails', () => ({
  mailFor: (kind: MailKind, c: MailContext) => (untrue.has(kind) ? null : { subject: `${kind} ${c.order?.reference ?? c.complaint?.number ?? ''}`.trim(), text: JSON.stringify({ state: c.order?.state, ids: c.event.ids, open: c.open?.map((e) => e.what), orders: c.orders?.length }) }),
  toHouse: (_: MailKind, c: MailContext) => (c.s.alertsTo?.length ? c.s.alertsTo : c.house.email ? [c.house.email] : []),
}))

/** The queue of mails and the alarms (test 24): a mail server that is there, that is gone, that comes back, and none at all. */
let payload: Payload, w: World, sink: Awaited<ReturnType<typeof mailSink>>, MEERA: Actor
const logged: unknown[] = []
beforeAll(async () => {
  sink = await mailSink()
  // The site looks at these when it starts.
  for (const [k, v] of Object.entries({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String(sink.port), SMTP_USER: 'house', SMTP_PASS: 'made-up', SMTP_FROM: 'website@house.invalid' })) vi.stubEnv(k, v)
  payload = await getPayload({ config: await (await import('@/payload.config')).default })
  vi.spyOn(payload.logger, 'error').mockImplementation(((...what: unknown[]) => { logged.push(what) }) as never)
  await payload.updateGlobal({ slug: 'site-settings', data: { email: 'house@house.invalid' } as never })
  w = await shopOpen(payload, { customerEmail: 'orders@house.invalid' } as never)
  const { id } = await payload.create({ collection: 'users', data: { email: 'meera@house.invalid', password: 'a-long-phrase-of-tests-1', name: 'Meera' } as never })
  MEERA = { kind: 'staff', id: id as number, name: 'Meera', role: 'editor' }
}, 120_000)
afterAll(async () => { await payload.db.destroy?.(); await sink.close() })
beforeEach(async () => { await w.forget(); sink.mails.length = 0; logged.length = 0; untrue.clear() })

const mail = (what: MailKind, x: object = {}) => ({ kind: 'mail' as const, what, to: 'buyer' as const, dueAt: w.at(0), ...x })
const waiting = async (...what: MailKind[]) => w.order(await w.piece(), {}, what.map((k) => mail(k)))
const theMail = async (id: number, n = 0) => (await w.events(id)).filter((e) => e.kind === 'mail')[n]
/** Nobody listens there. */
const downWhile = async (work: () => Promise<unknown>) => { const { transporter } = payload.email as never as { transporter?: never }; void transporter; const down = vi.spyOn(payload, 'sendEmail').mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED, while writing to buyer@test.invalid'), { code: 'ECONNREFUSED' })); try { return await work() } finally { down.mockRestore() } }

describe('a mail that is due', () => {
  it('goes to the address that stands in the order at that moment, with the words of that moment, and once', async () => {
    const o = await waiting('waiting')
    await moveOrder(payload, { id: o.id, state: 'awaiting' }, { buyerEmail: 'second@test.invalid' })
    expect(await sendDue(w.deps)).toEqual({ sent: 1, waiting: 0 })
    expect(sink.mails).toMatchObject([{ from: 'website@house.invalid', to: 'second@test.invalid', replyTo: expect.stringContaining('orders@house.invalid'), subject: `waiting ${o.reference}`, text: expect.stringMatching(/^{"state":"awaiting"/) }])
    expect(await theMail(o.id)).toMatchObject({ doneAt: w.at(0), tries: 1, problem: null })
    expect([await sendDue(w.deps), sink.mails.length]).toEqual([{ sent: 0, waiting: 0 }, 1])
  })
  it('goes out once also when the timer and a step send at the same moment', async () => {
    for (let i = 0; i < 8; i++) await waiting('waiting', 'paid')
    const all = await Promise.all([1, 2, 3, 4].map(() => sendDue(w.deps)))
    expect([all.reduce((n, r) => n + r.sent, 0), sink.mails.length, new Set(sink.mails.map((m) => m.subject)).size]).toEqual([16, 16, 16])
  })
  it('waits for its time, and the oldest goes first when there are more than one run takes', async () => {
    const [a, b, c] = [await waiting(), await waiting(), await waiting()], put = (id: number, dueAt: string) => together(payload, (t) => t.write({ order: id, ...mail('waiting', { dueAt }) }))
    await put(a.id, w.at(-MINUTE)); await put(b.id, w.at(-HOUR)); await put(c.id, w.at(MINUTE))
    expect(await sendDue(w.deps, 1)).toEqual({ sent: 1, waiting: 2 })
    expect(sink.mails.map((m) => m.subject)).toEqual([`waiting ${b.reference}`])
    expect([await sendDue(w.deps), sink.mails.length]).toEqual([{ sent: 1, waiting: 1 }, 2])
  })
  it('that is just being handed over has not failed. A buyer who opens his page at this moment would read that it has not gone out', async () => {
    const o = await waiting('waiting'), hand = payload.sendEmail.bind(payload)
    let meanwhile: OrderEvent | undefined
    const spy = vi.spyOn(payload, 'sendEmail').mockImplementationOnce((async (m: never) => { meanwhile = await theMail(o.id); return hand(m) }) as never)
    try { expect(await sendDue(w.deps)).toEqual({ sent: 1, waiting: 0 }) } finally { spy.mockRestore() }
    expect(meanwhile).toMatchObject({ doneAt: null, tries: 0, problem: null, dueAt: w.at(10 * MINUTE) })
    expect(await theMail(o.id)).toMatchObject({ doneAt: w.at(0), tries: 1, problem: null, dueAt: null })
  })
  it('that is no longer true is not sent, and says so', async () => {
    const o = await waiting('waiting')
    untrue.add('waiting')
    expect([await sendDue(w.deps), sink.mails]).toEqual([{ sent: 0, waiting: 0 }, []])
    expect(await theMail(o.id)).toMatchObject({ doneAt: w.at(0), problem: 'Not needed any more.' })
  })
  it('to the house goes to everybody who is to be told, and knows which alarms are open', async () => {
    const o = await waiting()
    await raise(w.deps, 'not-taken', { order: o.id, fact: String(o.id) })
    await w.quiet()
    await payload.updateGlobal({ slug: 'selling', data: { alertsTo: ['one@house.invalid', 'two@house.invalid'] }, context: { internal: true } })
    await raise(w.deps, 'bank-waiting', { order: o.id, fact: 'pay_1' })
    await w.quiet()
    await payload.updateGlobal({ slug: 'selling', data: { alertsTo: [] }, context: { internal: true } })
    expect(sink.mails.map((m) => m.to)).toEqual(['house@house.invalid', 'one@house.invalid, two@house.invalid'])
    expect(JSON.parse(sink.mails[1].text.split('\n')[0])).toEqual({ state: 'awaiting', ids: { alarm: 'bank-waiting' }, open: ['bank-waiting', 'not-taken'] })
  })
  it('whose address is missing says so and stays', async () => {
    const o = await waiting('waiting')
    await moveOrder(payload, { id: o.id, state: 'awaiting' }, { buyerEmail: null })
    expect([await sendDue(w.deps), await theMail(o.id)]).toMatchObject([{ sent: 0, waiting: 1 }, { doneAt: null, problem: 'There is no address to send it to.' }])
  })
})

describe('while the mail server does not answer', () => {
  it('a mail is tried again after 10 and 30 minutes, 2, 6 and then every 12 hours, for three days, and nothing personal is written down', async () => {
    const o = await waiting('paid'), waits: number[] = []
    await downWhile(async () => {
      for (let i = 0; i < 12; i++) {
        const before = w.clock.now.getTime()
        await sendDue(w.deps)
        const due = (await theMail(o.id)).dueAt
        if (!due) break
        waits.push((Date.parse(due) - before) / MINUTE)
        w.clock.pass(Date.parse(due) - before - 1000)
        await sendDue(w.deps) // a second too early
        w.clock.pass(1000)
      }
    })
    expect(waits).toEqual([10, 30, 120, 360, 720, 720, 720, 720, 720])
    expect(await theMail(o.id)).toMatchObject({ tries: 10, doneAt: null, dueAt: null, problem: 'The mail server did not take it (ECONNREFUSED).' })
    expect([sink.mails, logged.length, JSON.stringify([logged, await w.events(o.id)])]).toEqual([[], 10, expect.not.stringContaining('test.invalid')])
  })
  it('the mail leaves as soon as it is back', async () => {
    const o = await waiting('paid')
    await downWhile(() => sendDue(w.deps))
    expect([await sendDue(w.deps), sink.mails.length]).toEqual([{ sent: 0, waiting: 1 }, 0])
    w.clock.pass(10 * MINUTE)
    expect([await sendDue(w.deps), sink.mails.length, (await theMail(o.id)).problem]).toEqual([{ sent: 1, waiting: 0 }, 1, null])
  })
  it('one mail that fails does not hold up the others', async () => {
    const [a, b] = [await waiting('waiting'), await waiting('paid')]
    const real = payload.sendEmail, once = vi.spyOn(payload, 'sendEmail').mockRejectedValueOnce(new Error('no')).mockImplementation(real)
    expect(await sendDue(w.deps)).toEqual({ sent: 1, waiting: 1 })
    once.mockRestore()
    expect([(await theMail(a.id)).doneAt, sink.mails[0].subject]).toEqual([null, `paid ${b.reference}`])
  })
  it('a mail that has left, but could not be written down, comes a second time rather than never', async () => {
    const o = await waiting('paid'), db = payload.db, real = db.updateOne.bind(db)
    const dies = vi.spyOn(db, 'updateOne').mockImplementation((async (x: { data: Partial<OrderEvent> }) => { if (x.data.doneAt) throw new Error('The server was stopped.'); return real(x as never) }) as never)
    await sendDue(w.deps).catch(() => {})
    dies.mockRestore()
    expect([sink.mails.length, (await theMail(o.id)).doneAt]).toEqual([1, null])
    w.clock.pass(10 * MINUTE)
    expect([await sendDue(w.deps), sink.mails.length]).toEqual([{ sent: 1, waiting: 0 }, 2])
  })
  it('one that is cut off each time before anything is written down does not go out for ever', async () => {
    const o = await waiting('paid'), db = payload.db, real = db.updateOne.bind(db)
    const dies = vi.spyOn(db, 'updateOne').mockImplementation((async (x: { data: Partial<OrderEvent> }) => { if ('problem' in x.data) throw new Error('The server was stopped.'); return real(x as never) }) as never)
    try { for (let i = 0; i < 20; i++) { await sendDue(w.deps).catch(() => {}); w.clock.pass(DAY) } } finally { dies.mockRestore() }
    expect([sink.mails.length, (await theMail(o.id)).dueAt]).toEqual([11, null])
  })
})

it('without a mail server every mail stays, says why, and is not counted as tried; it leaves once there is one', async () => {
  const o = await waiting('waiting', 'paid')
  vi.stubEnv('SMTP_HOST', '')
  for (let i = 0; i < 12; i++) { expect(await sendDue(w.deps)).toEqual({ sent: 0, waiting: 2 }); w.clock.pass(DAY) }
  expect(await theMail(o.id, 1)).toMatchObject({ tries: 0, doneAt: null, problem: 'No mail server is set.' })
  vi.stubEnv('SMTP_HOST', '127.0.0.1')
  expect([await sendDue(w.deps), sink.mails.length, (await theMail(o.id, 1)).problem]).toEqual([{ sent: 2, waiting: 0 }, 2, null])
})

describe('what a mail says has begun only when it has left', () => {
  it('work on a piece: until then the buyer has not been told, and can still cancel', async () => {
    const o = await w.order(await w.piece({ availability: 'made-to-order' }), { state: 'making', madeToOrder: true, workBegunAt: w.at(0) }, [mail('work-begun')])
    await downWhile(() => sendDue(w.deps))
    expect((await w.row(o.id)).workToldAt).toBeFalsy()
    w.clock.pass(10 * MINUTE)
    await sendDue(w.deps)
    expect((await w.row(o.id)).workToldAt).toBe(w.at(0))
  })
  it('work on a piece, pressed by a colleague: a mail that cannot leave does not end the right to cancel, and one that has left does', async () => {
    const begun = async () => {
      const o = await w.linked(await w.piece({ availability: 'made-to-order' }), { madeToOrder: true })
      w.rzp.pay(o.linkId!, 'captured'); await settle(w.deps, o.id, 'timer'); w.clock.pass(DAY + MINUTE)
      expect(await step(w.deps, o.id, 'begin', { agreed: 'Size 14', how: 'phone' }, MEERA)).toMatchObject({ ok: true })
      await w.quiet(); return o
    }
    const press = async (id: number) => { const said = await step(w.deps, id, 'cancel', {}, { kind: 'buyer' }); await w.quiet(); return [said.ok, (await w.row(id)).state] }
    let kept = 0
    await downWhile(async () => { kept = (await begun()).id; expect(await press(kept)).toEqual([true, 'cancelled']) })
    const told = await begun()
    expect([(await w.row(told.id)).workToldAt, await press(told.id)]).toEqual([w.at(0), [false, 'making']])
    // Later the mail about the work would no longer be true, and what belongs to it is not written either.
    w.clock.pass(10 * MINUTE); await sendDue(w.deps)
    expect(await w.row(kept)).toMatchObject({ state: 'cancelled', workToldAt: null })
  })
  it('the copy of a complaint', async () => {
    const c = await payload.create({ collection: 'complaints', data: { name: 'Anitha', email: 'anitha@test.invalid', text: 'It is late.', state: 'new' } as never })
    // What the parallel part writes by itself is not what this is about.
    await payload.db.deleteMany({ collection: 'order-events', where: {} })
    await together(payload, (t) => t.write({ complaint: c.id, ...mail('complaint') }))
    await sendDue(w.deps)
    expect([sink.mails.map((m) => [m.to, m.subject]), (await payload.findByID({ collection: 'complaints', id: c.id })).copySentAt]).toEqual([[['anitha@test.invalid', `complaint ${c.number}`]], w.at(0)])
  })
})

describe('when a colleague changes the e-mail address of an order', () => {
  const HOME = { addressLine: '12, Marine Drive', locality: 'Ernakulam', pin: '682031', town: 'Kochi', stateCode: '32' as const }
  const moved = async () => {
    const o = await w.order(await w.piece(), { state: 'paid', ...HOME }), { stateCode: state, ...home } = HOME
    const said = await step(w.deps, o.id, 'correct', { name: o.buyerName!, phone: o.buyerPhone!, delivery: 'courier', ...home, state, email: 'new@test.invalid', called: 'on', how: 'phone' }, MEERA)
    return { o, said, row: await w.row(o.id) }
  }
  const sent = () => sink.mails.map((m) => [m.to, m.subject.split(' ')[0]])
  it('the old address hears of it before the answer is there, and the receipt goes to the new one', async () => {
    const { o, said, row } = await moved()
    expect([said, sent()[0]]).toMatchObject([{ ok: true, code: 'correct' }, [o.buyerEmail, 'details-changed']])
    expect([row.buyerEmail, await orderNow(payload, { token: o.token })]).toEqual(['new@test.invalid', null])
    await w.quiet(); await sendDue(w.deps)
    expect(sent()).toEqual([[o.buyerEmail, 'details-changed'], ['new@test.invalid', 'paid']])
  })
  it('and when that mail cannot leave, whoever pressed hears that he has to call; it is not tried again at an address that is no longer his', async () => {
    let was!: Awaited<ReturnType<typeof moved>>
    await downWhile(async () => { was = await moved(); await w.quiet() })
    expect([was.said, was.row.buyerEmail]).toMatchObject([{ ok: true, code: 'old-address' }, 'new@test.invalid'])
    w.clock.pass(DAY); await sendDue(w.deps)
    expect(sent()).toEqual([['new@test.invalid', 'paid']])
  })
})

describe('an alarm', () => {
  const alarms = async () => (await w.houseAlarms()).map((e) => [e.what, e.ids])
  it('rings once for each fact, with one mail, also when several notice it at the same moment', async () => {
    await Promise.all([1, 2, 3, 4, 5].map(() => raise(w.deps, 'signature', { fact: '2026-12-26' })))
    await raise(w.deps, 'signature', { fact: '2026-12-26' })
    expect([await alarms(), (await w.quiet(), sink.mails.length)]).toEqual([[['signature', null]], 1])
    // Somebody has pressed “Done”. The same fact does not ring again, the next one does.
    await together(payload, (t) => t.close({ order: null, codes: ['signature'] }))
    await raise(w.deps, 'signature', { fact: '2026-12-26' })
    expect(await alarms()).toEqual([])
    await raise(w.deps, 'signature', { fact: '2026-12-27' })
    expect((await alarms()).length).toBe(1)
  })
  it('stands beside another one of its kind, with what it is about, and one without a mail sends none', async () => {
    const o = await waiting()
    for (const payment of ['pay_1', 'pay_2']) await raise(w.deps, 'two-payments', { order: o.id, fact: payment, ids: { payment, amount: 500 } })
    await raise(w.deps, 'wish', { order: o.id, fact: 'x', mail: false })
    await w.quiet()
    expect((await w.events(o.id)).map((e) => [e.kind, e.what, e.to ?? null, e.ids ?? null])).toEqual([
      ['alarm', 'two-payments', null, { payment: 'pay_1', amount: 500 }], ['mail', 'house-alarm', 'house', { payment: 'pay_1', amount: 500, alarm: 'two-payments' }],
      ['alarm', 'two-payments', null, { payment: 'pay_2', amount: 500 }], ['mail', 'house-alarm', 'house', { payment: 'pay_2', amount: 500, alarm: 'two-payments' }], ['alarm', 'wish', null, null]])
    expect(sink.mails.length).toBe(2)
  })
})
