import type { postgresAdapter } from '@payloadcms/db-postgres'
import { DrizzleQueryError } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'
import { onlyIfOurs } from './liveDatabase'

type Adapter = ReturnType<typeof postgresAdapter>
type Options = Parameters<typeof postgresAdapter>[0]['pool']
type Client = Parameters<NonNullable<Options['onConnect']>>[0] & { release?: (close?: boolean) => void; connectionParameters?: { query_timeout?: number }; usedAt?: number }

/** Whether this is the site at work. A build, a script or a change of the tables is not. */
export const AT_WORK = Boolean(process.env.NEXT_RUNTIME) && process.env.NEXT_PHASE !== 'phase-production-build'
/**
 * How long a question may take in all, with the time it stands in the queue for a connection. When the database has fallen
 * silent the visitor is told so after that, and not only when the host gives up after minutes. Everything else takes the
 * time it needs, and so does a site that is being written: it changes its own tables while it starts.
 */
const PATIENCE = AT_WORK && process.env.NODE_ENV !== 'development' ? 5_000 : 0
/** Once nothing has come for so long, whoever comes in the next quarter of a minute does not wait as long to find it out anew. */
const LESS = 2_000, KNOWN_FOR = 15_000
let answeredAt = 0, silentUntil = 0
const patience = () => (Date.now() < silentUntil ? LESS : PATIENCE)
const answered = () => { answeredAt = Date.now(); silentUntil = 0 }
/** Says whether the question simply got no answer. If no other got one either in nearly all that time, the database is silent. */
function unanswered(e: Error, askedAt: number) {
  if ('severity' in e) answered() // A refusal is an answer as well.
  if (!/^(Query read timeout|timeout exceeded when|Connection terminated due to connection timeout)/.test(e.message)) return false
  if (Date.now() - Math.max(askedAt, answeredAt) > 0.9 * PATIENCE) silentUntil = Date.now() + KNOWN_FOR
  return true
}

/** How long the next question over this connection may take. */
const allow = (client: Client, time: number) => { if (PATIENCE && client.connectionParameters) client.connectionParameters.query_timeout = time }

/**
 * A question that was not answered in time still blocks its connection. Nobody gives that back when it was the first of a
 * transaction, so after five of them the site would have none left. It is given back and closed here, and whoever holds it
 * hears at once that it is gone, instead of waiting a second time.
 */
function dropWhenSilent(client: Client) {
  const ask = client.query.bind(client) as (...question: unknown[]) => unknown
  const query = (...question: unknown[]) => {
    const at = client.usedAt = Date.now(), answer = ask(...question)
    // Only the first question has stood in the queue before.
    allow(client, patience())
    if (answer instanceof Promise) answer.then(answered, (e: Error) => { if (unanswered(e, at)) { client.release?.(true); client.release = () => {} } })
    return answer
  }
  Object.assign(client, { query })
}

export const pool = (): Options => ({
  connectionString: process.env.DATABASE_URL || '',
  // Few connections for each running copy: on serverless hosting many copies share one database.
  max: Number(process.env.DATABASE_POOL_MAX || 5),
  connectionTimeoutMillis: PATIENCE || 30_000, query_timeout: PATIENCE || undefined,
  onConnect: async (client) => {
    // When a connection is cut off in the middle of a save, that question fails and says so. If nobody listens here as well, it ends the whole server.
    client.on('error', () => {})
    dropWhenSilent(client)
    await onlyIfOurs(client)
  },
})

/**
 * When the database is away as a copy of the site starts, Payload leaves a broken promise behind that nobody takes. The
 * host stops a program for that, and every visitor of that time would wait for a new start as well.
 */
export const staysUp = (adapter: Adapter): Adapter => ({ ...adapter, init: (given) => { const db = adapter.init(given); db.initializing.catch(() => {}); return db } })

const RESTED = 5_000, SIGN_OF_LIFE = 1_000
let goneBefore = 0

/**
 * Two things the pool does not do by itself. The time in the queue for a connection counts, or a question could wait there
 * as long as it may take, and then as long again for its answer. And a connection that has rested is asked for a sign of
 * life: the host stops a copy of the site between two visitors, its connections go dead meanwhile, and the next visitor
 * would be the one to find that out.
 */
export function lookAfter(made: Payload['db']['pool']) {
  if (!PATIENCE) return
  const { connect, query } = made as unknown as { connect: () => Promise<Client>; query: (...question: unknown[]) => Promise<unknown> }
  const isAlive = async (client: Client) => {
    const { usedAt = Date.now() } = client
    if (usedAt > Date.now() - RESTED) return true
    allow(client, SIGN_OF_LIFE)
    if (usedAt >= goneBefore && (await client.query('SELECT 1').then(() => true, () => false))) return true
    // Those that have rested as long as this one are gone too, and nobody waits for each of them.
    goneBefore = Date.now() - RESTED
    return false
  }
  const take = async () => {
    const at = Date.now(), until = at + patience(), left = () => Math.max(until - Date.now(), 500)
    for (;;) {
      made.options.connectionTimeoutMillis = left()
      const client = await connect.call(made).catch((e: Error) => { unanswered(e, at); throw e })
      if (await isAlive(client)) { allow(client, left()); return client }
      client.release?.(true)
    }
  }
  Object.assign(made, {
    query(...question: unknown[]) {
      const at = Date.now(), answer = query.apply(made, question)
      answer?.then(answered, (e: Error) => unanswered(e, at))
      return answer
    },
    connect: (done?: (e: Error | undefined, client?: Client, release?: unknown) => void) => (done ? void take().then((client) => done(undefined, client, client.release), done) : take()),
  })
}

/**
 * A question that fails repeats all that was to be written, a customer's name or a colleague's password, in its text and
 * in a list beside it, and a rule that refuses a row repeats all of that row. From there it would go into the host's log,
 * whoever writes the line. So it is left out right where the error is made, and so is most of a long question, which would
 * hide the cause behind it.
 */
Object.defineProperties(DrizzleQueryError.prototype, {
  params: { configurable: true, set(this: Error) { this.message = this.message.split('\nparams: ')[0].slice(0, 500) } },
  cause: { configurable: true, set(this: Error, value?: { detail?: string }) {
    // The name of the box stays, without what stood in it: Payload reads there what has to be unique.
    if (value?.detail) value.detail = `${/^Key \([^)]+\)=/.exec(value.detail)?.[0] ?? ''}(…)`
    Object.defineProperty(this, 'cause', { value, configurable: true, enumerable: true, writable: true })
  } },
})
