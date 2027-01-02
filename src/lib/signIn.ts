import { pbkdf2 } from 'node:crypto'
import { promisify } from 'node:util'
import { type AuthStrategy, type CollectionAfterErrorHook, type CollectionAfterLoginHook, type CollectionAfterOperationHook, type CollectionBeforeOperationHook, commitTransaction, initTransaction, JWTAuthentication, LockedAuth, type Payload, type PayloadRequest } from 'payload'
import { generateCookie, parseCookies } from 'payload/shared'
import { write } from '@/hooks/audit'
import { signTime, verifyTime } from './enquiry'

/** What everybody hears who does not get in, so that nobody can find out which addresses have an account. */
const REFUSED = 'You could not be signed in. The address or the password is not right, or there were too many tries. Check both, or try again in a quarter of an hour.'
/** A refusal comes after a second, or at the next full one when the site is slow, whatever was wrong: its time would tell. */
const SECOND = 1000
export const notBefore = (from: number) => new Promise((r) => setTimeout(r, SECOND - ((Date.now() - from) % SECOND)))
const YEAR = 365 * 24 * 3600

/**
 * Payload takes a sign-in only from pages of the address in the setting. The site has others, which the host gives it, and
 * there everything could be read and nothing saved. So a sign-in counts as well when the page and the request have the
 * same address: a browser says so by itself, and no other site can make it. Only a page that came over an open line can
 * be anybody's under that name.
 * It stands in the place of the one Payload brings along, which would only ask a silent database a second time.
 */
export const signedIn: AuthStrategy = {
  name: 'local-jwt',
  authenticate: (args) => {
    const headers = new Headers(args.headers), from = headers.get('origin') ?? '', page = URL.canParse(from) ? new URL(from) : null
    const open = page?.protocol === 'http:' && headers.get('x-forwarded-proto')?.startsWith('https')
    if (page?.host === headers.get('host') && !open) { headers.delete('origin'); headers.set('sec-fetch-site', 'same-origin') }
    // A person who could not be looked up is nobody to Payload. That the database failed is kept, so that they are told so.
    const findByID: Payload['findByID'] = (asked) => args.payload.findByID(asked).catch((e) => { if (args.req && e.status !== 404) args.req.context.unanswered = e; throw e })
    return JWTAuthentication({ ...args, headers, payload: Object.create(args.payload, { findByID: { value: findByID } }) })
  },
}

export type Account = { id: number; email: string; name?: string | null; role?: string | null; hash?: string | null; loginAttempts?: number | null; lockUntil?: string | null; strangersLockedUntil?: string | null; usedPasses?: Record<string, number> | null; sessions?: { id: string }[] | null }
export const account = (payload: Payload, email?: string, req?: PayloadRequest) => (email ? payload.db.findOne<Account>({ collection: 'users', where: { email: { equals: email.trim().toLowerCase() } }, req }) : null)
export const closed = (until?: string | null) => Boolean(until) && new Date(until!) > new Date()
const mark = (id: number) => `payload-device-${id}`
const markKey = (payload: Payload, id: number) => `${payload.secret}:device:${id}`

/**
 * Five wrong tries close an account for a quarter of an hour, and anybody can make them. A stranger must not shut a
 * colleague out that way, so a device on which this person has signed in before is let through, and the lock goes on for
 * everybody else. A device is let through once in that time, so nobody can guess on it without end either. Whoever comes
 * with a link for a new password is trusted in the same way. A device is known by the moment of its last sign-in.
 */
export function atTheDoor(payload: Payload, user: Account, headers: Headers, trusted = false) {
  const at = verifyTime(markKey(payload, user.id), parseCookies(headers).get(mark(user.id))), device = at && Date.now() - at < YEAR * 1000 ? at : null
  const known = trusted || device !== null, strangersOut = closed(user.strangersLockedUntil)
  return { device, keptOut: !known && strangersOut, letThrough: known && closed(user.lockUntil) && !strangersOut }
}

export const beforeSignIn: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  if (operation !== 'login') return args
  req.context.signInAt = Date.now()
  const { payload } = req, { email, password } = (args as { data: { email?: string; password?: string } }).data
  // The very first account is made in the same step, and nobody else can see it yet.
  const user = await account(payload, email, req), { keptOut, letThrough } = user ? atTheDoor(payload, user, req.headers) : {}
  if (user && letThrough) {
    // Only as long as it is the lock that was seen here: of many tries sent at once, one begins the count anew and not each of them.
    await payload.db.updateOne({ collection: 'users', where: { and: [{ id: { equals: user.id } }, { lockUntil: { equals: user.lockUntil } }] }, options: { atomic: true }, data: { strangersLockedUntil: user.lockUntil, lockUntil: null, loginAttempts: 0 }, returning: false })
    return args
  }
  // Without an account, or with a closed one, the password is not looked at. The same work is done all the same, because its time would tell.
  if (!user || keptOut || closed(user.lockUntil)) await promisify(pbkdf2)(password || '', payload.secret, payload.config.auth.passwordHashIterations, 32, 'sha256')
  if (keptOut) throw new LockedAuth(req.t)
  return args
}

export const refuseAlike: CollectionAfterErrorHook = async ({ error, req }) => {
  // Somebody opened a link for a new password a second time, or a day too late.
  if (/^Token is either invalid/.test(error.message)) return { status: 403, response: { errors: [{ message: 'This link does not work any more. A link works once, for a day. Ask for a new one on the sign-in page.' }] } }
  const asked = req?.context.signInAt as number | undefined
  if (!asked || (error as { status?: number }).status !== 401) return
  await notBefore(asked)
  return { status: 401, response: { errors: [{ message: REFUSED }] } }
}

/** Whoever comes in, with the password or with a link, is known on this device from then on. */
export const knowDevice: CollectionAfterLoginHook<Account> = ({ collection, req, user }) => {
  req.responseHeaders ??= new Headers()
  req.responseHeaders.append('Set-Cookie', generateCookie({ name: mark(user.id), value: signTime(markKey(req.payload, user.id)), path: '/api/users', maxAge: YEAR, httpOnly: true, sameSite: 'Lax', secure: collection.auth.cookies.secure, returnCookieAsObject: false }) as string)
}

/** Payload would save an unlocking before the line about it is written. Begun here, the two are one step in the database. */
export const beforeUnlock: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  if (operation === 'unlock') req.context.stepBegun = await initTransaction(req)
  return args
}
/** A lock that somebody lifts is lifted for everybody, and it stands in the record of changes. */
export const noteUnlock: CollectionAfterOperationHook = async ({ args, operation, req, result }) => {
  if (operation !== 'unlock') return result
  const user = await account(req.payload, (args as { data: { email?: string } }).data.email, req)
  if (user) {
    await req.payload.db.updateOne({ collection: 'users', id: user.id, data: { strangersLockedUntil: null }, req, returning: false })
    await req.payload.db.updateOne({ collection: 'second-steps', where: { account: { equals: user.id } }, data: { wrong: null }, req, returning: false })
    await write(req, { action: 'lock lifted', area: 'users', document: String(user.id) })
  }
  if (req.context.stepBegun) await commitTransaction(req)
  return result
}
