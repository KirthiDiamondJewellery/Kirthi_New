'use server'
import { headers } from 'next/headers'
import type { Payload, PayloadRequest, Where } from 'payload'
import type { Complaining } from '@/components/shop/ComplaintForm'
import { numbersToCall } from '@/lib/callUs'
import { cms, seller, SITE_URL } from '@/lib/cms'
import { checkComplaint } from '@/lib/complaints'
import { readable } from '@/lib/contact'
import { noteLostRequest } from '@/lib/failed'
import { fault } from '@/lib/fault'
import { inTurn } from '@/lib/oneAtATime'
import type { Complaint } from '@/lib/orders/contract'
import { depsNow } from '@/lib/orders/deps'
import { sendDue } from '@/lib/orders/events'
import { readForm } from '@/lib/orders/form'
import { day } from '@/lib/orders/words'
import { officerOf } from '@/lib/selling'
import { ago } from '@/lib/timedCall'
import { senderOf } from '@/lib/visitor'

const HOUR = 3600_000
/**
 * With each complaint a mail goes to an address that anybody can type. So a connection may send only a few in an hour,
 * its neighbours together some more, and everybody together no more than this in a day.
 */
const PER_LINE = 5, PER_RANGE = 30, PER_DAY = 300

/** Why no more are taken just now, or null. The first half of `sender` stands for the range that the connection belongs to. */
async function tooMany(req: PayloadRequest, sender: string): Promise<string | null> {
  const count = async (since: number, where: Where = {}) => (await req.payload.count({ collection: 'complaints', req, where: { and: [{ createdAt: { greater_than: ago(since) } }, { via: { equals: 'site' } }, where] } })).totalDocs
  const [line, range, all] = await Promise.all([count(HOUR, { sender: { equals: sender } }), count(HOUR, { sender: { contains: sender.slice(0, sender.length / 2) } }), count(24 * HOUR)])
  if (all >= PER_DAY) {
    noteLostRequest(new Error(`${PER_DAY} complaints came in within a day. No more are recorded until there are fewer.`))
    return 'Very many complaints came in today, and yours could not be recorded.'
  }
  return line >= PER_LINE || range >= PER_RANGE ? 'Too many complaints have come from this connection.' : null
}

/** What is shown once: all that was recorded, as the law asks. */
const shown = (c: Complaint, officer: string): Complaining['kept'] => ({
  number: c.number!, received: day(new Date(c.receivedAt!)), settles: day(new Date(c.settleBy!)), officer, address: `${SITE_URL}/complaints/${c.number}`,
  told: [['What happened', c.text], ['Your name', c.name], ['Phone', c.phone && readable(c.phone)], ['E-mail', c.email], ['Order number', c.orderNumber]].flatMap(([what, said]) => (said ? [[what!, said] as [string, string]] : [])),
})

/** What the form for complaints is sent to. Nobody is given a number before the complaint is stored, and whoever cannot be given one hears whom to call. */
export async function complain(_before: Complaining, form: FormData): Promise<Complaining> {
  const { website, ...values } = readForm(form), answer = (x: Partial<Complaining>): Complaining => ({ values, errors: {}, form: null, kept: null, n: Date.now(), ...x })
  const checked = checkComplaint(values)
  if ('errors' in checked) return answer({ errors: checked.errors })
  let payload: Payload | undefined
  const sorry = async (why = 'Your complaint could not be recorded just now.') => answer({ form: `${why} ${await numbersToCall(payload)}` })
  try {
    payload = await cms()
    const officer = officerOf((await seller()).house)?.name
    // Only a machine fills in a field that nobody sees.
    if (website || !officer) return await sorry()
    // The very same a moment ago: a second tap, or a retry after the answer was lost on the way.
    const same = Object.entries(checked.data).map(([box, v]): Where => ({ [box]: v ? { equals: v } : { exists: false } }))
    const sender = senderOf(await headers()), p = payload
    const done = await inTurn(payload, `complaints of ${sender.slice(0, sender.length / 2)}`, async (req): Promise<{ kept: Complaint; fresh: boolean } | string> => {
      const { docs: [again] } = await p.find({ collection: 'complaints', where: { and: [{ createdAt: { greater_than: ago(HOUR / 6) } }, { via: { equals: 'site' } }, ...same] }, limit: 1, depth: 0, req })
      return again ? { kept: again, fresh: false } : (await tooMany(req, sender)) ?? { kept: await p.create({ collection: 'complaints', data: { ...checked.data, via: 'site', state: 'new', sender }, req }), fresh: true }
    })
    if (typeof done === 'string') return await sorry(done)
    const kept = shown(done.kept, officer)
    if (!done.fresh) return answer({ kept })
    // The copy leaves once the answer is out. If it cannot, it waits for the timed call.
    const deps = depsNow(payload), { logger } = payload
    deps.later(() => sendDue(deps).then(() => {}, (e) => logger.error(fault(e), 'The mails about a complaint wait for the timed call.')))
    return answer({ kept })
  } catch (e) {
    noteLostRequest(e)
    const told = 'A complaint could not be recorded. The visitor was asked to call.'
    if (payload) payload.logger.error(fault(e), told)
    else console.error(told, fault(e))
    return sorry()
  }
}
