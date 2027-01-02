import { type AfterErrorHook, type Endpoint, Forbidden, type PayloadRequest } from 'payload'
import { afterwards, noteProblem, plain } from './problems'

type Broken = { name?: string; message?: string; stack?: string; code?: string; status?: number; isPublic?: boolean; constraint?: string; table?: string; column?: string; cause?: unknown }

/** When the store does not take a file, the storage plugin writes its name into the log. A paper or a photograph is often called after a client. */
export const withoutNames = (line: string) => line.replace(/( with filename )(\\.|[^"\\])*/g, '$1[name]')

/** An error as it goes into the host's log: its kind, and where in the code it happened. Never what somebody typed. */
export function forTheLog(error: unknown): Record<string, unknown> {
  const e = (error ?? {}) as Broken
  const where = String(e.stack ?? '').split('\n').filter((l) => /^\s*at /.test(l)).join('\n')
  return { type: e.name ?? 'Error', message: plain(String(e.message ?? error), 600), stack: where, status: e.status, code: e.code, constraint: e.constraint, table: e.table, column: e.column, ...(e.cause ? { cause: forTheLog(e.cause) } : {}) }
}

/**
 * What was sent cannot be read, or did not arrive: a character that no keyboard makes, half a form, half a letter in the
 * address, a phone that lost its connection. A stranger can send that all day, and it is no fault of the site. Most of
 * these errors say so only until the request has been read. After that they would come from the site's own code.
 */
const unreadable = (error: unknown, read = false) => {
  const e = (error ?? {}) as Broken
  if (/^(22021|22P05)$/.test(String(e.code ?? (e.cause as Broken | undefined)?.code))) return true
  return !read && (/^(SyntaxError|URIError)$/.test(e.name ?? '') || /^(aborted$|Upload timeout|Unexpected end of (form|file)|Malformed |Multipart: |Missing Content-Type|Unsupported content type|Request is not eligible)/i.test(e.message ?? ''))
}

/**
 * Next hears of some errors that are no fault of the site either: a request that Payload reads before it minds its own
 * errors, and a call of the admin's functions from a page that was left open overnight, or since before the last
 * deployment. The calls of strangers are sorted out in src/instrumentation.ts.
 */
export function isNoFault(error: unknown, { routePath, routeType }: { routePath: string; routeType: string }) {
  const { name = '', message = '' } = (error ?? {}) as Broken, called = routeType === 'action'
  if (called && (/^(InvalidCharacter|Operation)Error$/.test(name) || /^(Unauthorized|Unknown Server Function|Invalid Server Action payload)/.test(message))) return true
  return /^The router state header/.test(message) || ((called || routePath.includes('/api/')) && unreadable(error))
}

/** A visitor's request that could not be stored. The owner finds it on the first screen, and /health says it for an hour. */
export const noteLostRequest = (error: unknown) => afterwards(() => noteProblem(error, { page: '/enquire', path: '/enquire' }))

/** Notes a fault at one of the admin's own addresses, without the number or the name in it, which can be a client's. */
function note(req: PayloadRequest, error: unknown) {
  const page = (req.pathname ?? '/api').replace(/\/\d+(?=\/|$)/g, '/[id]').replace(/(\/file\/).+/, '$1[name]')
  afterwards(() => noteProblem(error, { page, path: page }))
}

/** What does not work and what to do about it, as far as the site knows. */
function reason(error: unknown): [string, string] | null {
  const all: Broken[] = []
  for (let e = error as Broken | undefined; e && all.length < 5; e = e.cause as Broken | undefined) all.push(e)
  const codes = all.map((e) => e.code).join(' '), words = all.map((e) => e.message).join(' '), later = 'Please try again in a few minutes.'
  if (/\b(25006|53100|42501)\b/.test(codes)) return ['the database takes nothing new', 'Please tell whoever looks after the site.']
  if (/\b(ECONN\w+|ETIMEDOUT|ENOTFOUND|EPIPE|EAI_AGAIN|08\w{3}|57P\d\d|53300|55000)\b/.test(codes) || /read timeout|timeout exceeded|connection timeout|connection terminated|not queryable|cannot (connect|begin)/i.test(words)) return ['the database does not answer', later]
  return /Vercel Blob/.test(words) ? ['the storage for photographs and papers does not answer', later] : null
}

/** What was sent names an entry that is not there, or a number that no box of the database holds. Nothing of it is a fault of the site. */
function notThere(error: unknown): string | null {
  const all = [error, (error as Broken | undefined)?.cause].map((e) => (e ?? {}) as Broken), is = (code: string) => all.find((e) => e.code === code)
  if (/^insert or update /.test(is('23503')?.message ?? '')) return 'Something that is chosen here is not there any more, so nothing was saved. Please load the page again and choose once more.'
  return is('22003') ? 'One of the numbers in this is too large, so nothing was saved. Please check them.' : null
}

/** What Payload answers in place of an error whose words are not meant for the reader. */
const UNSAID = 'Something went wrong.'
/**
 * When the site itself has failed, staff hear what does not work and what to do, and the owner finds the fault on the
 * first screen. Where the database did not answer who is signed in, Payload would say that they are not allowed to do this.
 * A list that knows its own faults is asked before: the library of photographs says what became of an upload.
 */
export const sayWhatFailed: AfterErrorHook = ({ error, req, result }) => {
  const { status = 500, isPublic } = error as Broken
  const unknown = [401, 403].includes(status) ? req.context.unanswered : undefined
  const said = (result as { errors?: { message?: string }[] } | undefined)?.errors?.[0]?.message
  if (!unknown && (status < 500 || (!isPublic && said !== UNSAID))) return
  if (unreadable(error, Boolean(req.data))) return { status: 400, response: { ...result, errors: [{ message: 'Something in this cannot be read, or it did not arrive in full, so nothing was saved. Please try again. If you pasted a text, type it instead.' }] } }
  const gone = unknown ? null : notThere(error)
  if (gone) return { status: 400, response: { ...result, errors: [{ message: gone }] } }
  note(req, unknown ?? error)
  // Whoever threw it with words for the reader has said it already.
  if (!unknown && isPublic) return
  const [what, then] = reason(unknown ?? error) ?? [], nothing = req.method === 'GET' ? '' : ' Nothing was saved.'
  const message = what ? `At the moment ${what}, so this could not be done.${nothing} ${then}` : `A fault in the site stopped this.${nothing} Please try again. If it happens again, tell whoever looks after the site.`
  return { status: what ? 503 : 500, response: { ...result, errors: [{ message }] } }
}

/**
 * Every record is closed to visitors, but asked for one by its number, Payload says at some doors whether there is such a
 * record, and so how many requests, papers or colleagues there are. Whoever is not signed in is turned away before it
 * looks. One door is for visitors (src/lib/openCertificate.ts): it says the same of everything that it does not give out. And a door that answers with a fault of its own, as the one for photographs does, tells the owner too.
 */
export const guarded = (e: Endpoint): Endpoint => ({ ...e, handler: async (req) => {
  if (/:id\b/.test(e.path) && !req.user && !e.custom?.forVisitors) throw new Forbidden(req.t)
  const answer = await e.handler(req)
  if (answer.status >= 500) note(req, new Error(`This address answered ${answer.status}.`))
  return answer
} })
