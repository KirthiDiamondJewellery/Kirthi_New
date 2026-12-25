import type { postgresAdapter } from '@payloadcms/db-postgres'
import { DrizzleQueryError } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'
import { onlyIfOurs } from './liveDatabase'

type Options = Parameters<typeof postgresAdapter>[0]['pool']
type Client = Parameters<NonNullable<Options['onConnect']>>[0] & { release?: (close?: boolean) => void; connectionParameters?: { query_timeout?: number } }

/**
 * How long a question may take in all, with the time it stands in the queue for a connection. When the database has fallen
 * silent the visitor is told so after that, and not only when the host gives up after minutes. A build, a script or a
 * change of the tables takes the time it needs.
 */
const PATIENCE = process.env.NEXT_RUNTIME && process.env.NEXT_PHASE !== 'phase-production-build' ? 5_000 : 0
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
    const at = Date.now(), answer = ask(...question)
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

/** Without this a question could wait in the queue as long as it may take, and then as long again for its answer. */
export function countTheQueue(made: Payload['db']['pool']) {
  if (!PATIENCE) return
  const { connect, query } = made as unknown as Record<'connect' | 'query', (...args: unknown[]) => Promise<Client>>
  Object.assign(made, {
    query(...question: unknown[]) {
      const at = Date.now(), answer = query.apply(made, question)
      answer?.then(answered, (e: Error) => unanswered(e, at))
      return answer
    },
    connect(done?: (e: Error | undefined, client: Client | undefined, release: unknown) => void) {
      const at = Date.now(), until = at + patience()
      made.options.connectionTimeoutMillis = patience()
      const left = (client?: Client) => { if (client) allow(client, Math.max(until - Date.now(), 500)); return client }
      if (done) return connect.call(made, (e: Error | undefined, client: Client | undefined, release: unknown) => done(e, left(client), release))
      return connect.call(made).then(left, (e: Error) => { unanswered(e, at); throw e })
    },
  })
}

/**
 * A question that fails repeats all that was to be written, a customer's name or a colleague's password, in its text and
 * in a list beside it. From there it would go into the host's log, whoever writes the line. So it is left out right where
 * the error is made, and so is most of a long question, which would hide the cause behind it.
 */
Object.defineProperty(DrizzleQueryError.prototype, 'params', { configurable: true, set(this: Error) { this.message = this.message.split('\nparams: ')[0].slice(0, 500) } })
