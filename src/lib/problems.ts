import { after } from 'next/server'
import { getPayload, type PayloadRequest } from 'payload'

type Fault = { page: string; example: string; kind: string; message: string }
/** Counted here, and written down at most once a minute for each kind, so that a fault on a busy page is not a flood of its own. */
type Counted = { fault: Fault; times: number; writtenAt: number; at: number }
/**
 * One list for the whole running copy of the site. The built site has this file three times: for the pages, for the other
 * addresses, and for what Next calls by itself. Which of them notes a fault depends on what was asked for first, and
 * /health has to know of it in any case.
 */
const pending = ((globalThis as { faultsOfTheSite?: Map<string, Counted> }).faultsOfTheSite ??= new Map())
const MINUTE = 60_000

/** What an error says about the site, without what it says about a person: a database error repeats all that was to be written behind "params", and in quotes what it could not read. */
export const plain = (message: string, length = 200) => message.split(/\bparams\b/)[0].replace(/(\.{3})?"[^]*"(\.{3})?(?= is not valid JSON)/, '…').replace(/: "[^"]*"/g, ': …').replace(/[^\s@]+@[^\s@]+/g, '…').replace(/\+?\d[\d\s-]{6,}\d/g, '…').slice(0, length).trim()

/**
 * The address of a story or a commission can be the name of a client, that of an order is the key to it, and what stands behind
 * /reset/ is the key to somebody's account. The owner shows this list to whoever looks after the site.
 */
const nameless = (path: string) => path.split('?')[0].replace(/^\/(brides|bespoke|order|complaints)\/.+/, '/$1/…').replace(/(\/reset\/).+/, '$1…')

/** Whether somebody who is signed in sent this. A database that does not say leaves it open, and then what failed is noted. */
export async function fromTheHouse(sent: Record<string, string | string[] | undefined>) {
  const headers = new Headers(['cookie', 'authorization', 'host', 'origin', 'sec-fetch-site'].flatMap((name) => (sent[name] ? [[name, String(sent[name])] as [string, string]] : [])))
  const req = { headers } as PayloadRequest
  try {
    const { user } = await (await getPayload({ config: (await import('@payload-config')).default })).auth({ headers, req })
    return Boolean(user || req.context.unanswered)
  } catch { return true }
}

/** Notes a fault for the owner's first screen. It must never cause a second one, so whatever goes wrong here ends here. */
export async function noteProblem(error: unknown, at: { page: string; path: string }) {
  const e = (error ?? {}) as { name?: string; message?: string; digest?: string; code?: string; cause?: { code?: string } }
  // The folder names in brackets are for the people who build the site.
  const page = at.page.replace(/\/\([^)]*\)/g, '').replace(/\/(page|route)$/, '') || '/'
  const kind = [e.name ?? 'Error', e.code ?? e.cause?.code, e.digest].filter(Boolean).join(' ')
  const fault: Fault = { page, example: nameless(at.path).slice(0, 200), kind, message: plain(String(e.message ?? error ?? '')) }
  const key = `${page} ${kind} ${fault.message}`.slice(0, 400)
  const seen = pending.get(key) ?? { fault, times: 0, writtenAt: 0, at: 0 }
  seen.times++
  seen.at = Date.now()
  pending.set(key, seen)
  if (pending.size > 200) pending.delete(pending.keys().next().value!)
  if (Date.now() - seen.writtenAt > MINUTE) await writeDown(key, seen)
  else again()
}

let next: NodeJS.Timeout | null = null
/** Nobody may meet the same fault again. So what is only counted, or could not be written down, is written a minute later without anybody asking: the host may answer /health with another copy of the site. */
const again = () => { next ??= setTimeout(() => { next = null; void catchUp() }, MINUTE).unref() }

async function writeDown(key: string, seen: Counted) {
  const { fault, times } = seen, lastAt = new Date(seen.at).toISOString()
  seen.times = 0
  seen.writtenAt = Date.now()
  try {
    // The configuration uses this file itself, so it is asked for only here.
    const payload = await getPayload({ config: (await import('@payload-config')).default })
    const there = (await payload.find({ collection: 'problems', where: { key: { equals: key } }, limit: 1, depth: 0 })).docs[0]
    if (there) await payload.update({ collection: 'problems', id: there.id, data: { times: (there.times ?? 0) + times, lastAt }, context: { ownNote: true } })
    else await payload.create({ collection: 'problems', data: { key, ...fault, times, firstAt: lastAt, lastAt }, context: { ownNote: true } })
  } catch {
    seen.times += times
    console.error('A fault of the site could not be noted.', { page: fault.page, kind: fault.kind })
    again()
  }
}
/** What was only counted is written down too. While the database is gone none of its faults can be, and /health asks for it as soon as the database answers. */
export const catchUp = () => Promise.all([...pending].filter(([, seen]) => seen.times).map(([key, seen]) => writeDown(key, seen)))
/** Whether something failed at this address since then, as far as this running copy of the site knows. A database that takes nothing new does not take a note of it either. */
export const failedHere = (page: string, since: number) => [...pending.values()].some((p) => p.fault.page === page && p.at > since)
/** Writes what is still only counted the next time the same fault comes. For tests. */
export const flushProblems = () => pending.forEach((p) => { p.writtenAt = 0 })
export const forgetProblems = () => { pending.clear(); clearTimeout(next ?? undefined); next = null }

/** Done once the answer is out. Outside a request, in a script or a test, it is done at once. */
export const afterwards = (work: () => Promise<unknown>) => { try { after(work) } catch { void work() } }
