import { randomUUID } from 'node:crypto'
import { type PostgresAdapter, sql } from '@payloadcms/db-postgres'
import { APIError, type Payload, type PayloadRequest } from 'payload'

type Step = { execute: (q: unknown) => Promise<{ rows: Record<string, unknown>[] }> }
/** The transaction in which this request saves. */
const stepOf = async (req: PayloadRequest) => req.payload.db.sessions?.[String(await req.transactionID)]?.db as Step | undefined

/**
 * Two people can save the same thing at the same moment. Each would start from what was there before, and what the first
 * has done would be overlooked by the second. So whoever comes second waits here until the first has stored everything,
 * and only then looks. The database lets the next one in by itself, however a save ends.
 */
export async function oneAtATime(req: PayloadRequest, ...things: string[]) {
  const step = await stepOf(req)
  if (!step || !things.length) return
  try {
    // Nobody waits long for that. After four seconds the person is told.
    await step.execute(sql`SELECT set_config('lock_timeout', '4s', true)`)
    // Several are always taken in the same order, so that no two people wait for each other.
    await step.execute(sql`SELECT pg_advisory_xact_lock(hashtext(thing)) FROM unnest(${sql.param(things.sort())}::text[]) AS thing`)
  } catch (e) {
    // The database ends the wait then, and also when two wait for each other after all.
    if (!['40P01', '55P03'].includes(String((e as { cause?: { code?: string } }).cause?.code))) throw e
    throw new APIError('This is still being saved from somewhere else, so nothing was saved from this screen. Try once more in a moment.', 409, undefined, true)
  }
}

/**
 * Something is written down for good before the change it belongs to is stored, so that it stays when that falls through. A
 * small database has no second connection to give for it, so it is stored over this one, and the change goes on in a new
 * transaction. That is only right for the first thing of a change: when something was written before, all of it waits.
 */
export async function atOnce(req: PayloadRequest, write: () => Promise<unknown>) {
  const step = await stepOf(req), before = step && (await step.execute(sql`SELECT txid_current_if_assigned() AS written`)).rows[0].written
  await write()
  if (step && !before) await step.execute(sql`COMMIT AND CHAIN`)
}

/**
 * The same for what comes from a form of the site: look how many there are, and store one more. Of a hundred that are sent
 * in one moment each would otherwise look before the others are stored, and no limit would hold. All of `work` goes over
 * this one connection, with the `req` it is given. When the database does not store it, this throws.
 */
export async function inTurn<T>(payload: Payload, thing: string, work: (req: PayloadRequest) => Promise<T>): Promise<T> {
  const db = payload.db as unknown as PostgresAdapter, transactionID = randomUUID()
  return db.drizzle.transaction(async (step) => {
    db.sessions[transactionID] = { db: step, resolve: async () => {}, reject: async () => {} }
    const req = { payload, transactionID, context: {} } as unknown as PayloadRequest
    try { await oneAtATime(req, thing); return await work(req) } finally { delete db.sessions[transactionID] }
  })
}
