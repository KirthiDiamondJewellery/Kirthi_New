import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, randomInt } from 'node:crypto'
import { addDataAndFileToRequest, APIError, type CollectionAfterChangeHook, type CollectionAfterDeleteHook, type CollectionAfterErrorHook, type CollectionAfterLoginHook, type CollectionBeforeLoginHook, type CollectionBeforeOperationHook, commitTransaction, createLocalReq, type Endpoint, getFieldsToSign, type GlobalAfterChangeHook, initTransaction, jwtSign, killTransaction, type Payload, type PayloadRequest } from 'payload'
import { addSessionToUser, generateCookie, generatePayloadCookie, parseCookies } from 'payload/shared'
import { roleOf } from '@/access'
import { write } from '@/hooks/audit'
import { figures } from './contact'
import { deviceInWords } from './device'
import { signTime, verifyTime } from './enquiry'
import { momentInWords } from './india'
import { appLink, inLetters, whenOf } from './oneTimeCode'
import { type Account, account, atTheDoor, closed, notBefore } from './signIn'

/**
 * The second step at sign-in: after the password a code from the phone. The password alone gives no session and no token, only
 * a pass that opens the page for the code, and that for a quarter of an hour. Who is asked stands in the site settings.
 */

type Req = PayloadRequest
/** Wrong codes in a row, for each device that is known and for all others together, and how long they have to wait. A new password ends the waiting, not the count. */
type Wrong = { of: string; by: Record<string, { times: number; until: number }> }
type Held = { id: number; account: number; sealed: string; last: number; spares: string[]; wrong?: Wrong | null; createdAt: string }

const PASS = 'payload-second-step', PASS_LASTS = 15 * 60_000, BY_LINK = 'link'
const AGAIN = 'This took too long, or it was finished in another window. Please sign in again.'
const NO_CODE = 'This is no code. A code from the app has six figures, a spare code has eight.'
/** What the entry in the app is called. Some apps write a new one over an older one of the same name, so a trial version of the site has a name of its own. */
export const appName = () => (process.env.VERCEL_ENV === 'preview' ? 'Kirthi admin trial' : 'Kirthi admin')
const wrongCode = () => `This code is not right. A code counts for half a minute and only once, so wait for the next one. If none is taken, let the phone set its clock by itself, and if the app shows “${appName()}” twice, try the other entry.`
const WRONG_SPARE = 'This spare code is not right, or it has been used already: each of them counts once. Read it from your paper once more, or take another one.'
/** While it is set up. The key goes with the pass, so after another sign-in the app still has the one of before. */
const WRONG_YET = 'This code is not right. Wait for the next one. If none is taken, add the account to the app once more, as in step 2: the picture is a new one at every sign-in, and only the newest entry counts. Also let the phone set its clock by itself.'
const CLOSED = 'There were too many wrong tries, so this account is closed for a quarter of an hour. After that, sign in again.'
/** Everybody who has set it up is out then, every owner too. So this does not send anybody to an owner, as the other pages do. */
export const NEW_KEY = 'The key of the site was changed, so it cannot look at the codes of anybody’s phone any more, nor at the spare ones. Tell whoever looks after the site: they let an owner in with one command, and the owner takes the second step off your account. Your password stays.'
const refuse = (message: string, status = 401): never => { throw new APIError(message, status, undefined, true) }

/** Who is asked. A setting that cannot be read lets nobody in: the error goes on to whoever wanted to sign in. */
type Who = 'nobody' | 'owner' | 'everybody'
const whoIsAsked = async (payload: Payload, req?: Req) => (await payload.db.findGlobal<{ id: number; secondStep?: Who | null }>({ slug: 'site-settings', select: { secondStep: true }, req })).secondStep ?? 'nobody'
const isAsked = (who: Who, user: { role?: string | null }) => who === 'everybody' || (who === 'owner' && user.role === 'owner')
export const asksFor = async (payload: Payload, user: { role?: string | null }, req?: Req) => isAsked(await whoIsAsked(payload, req), user)
export const heldFor = (payload: Payload, id: number, req?: Req) => payload.db.findOne<Held>({ collection: 'second-steps', where: { account: { equals: id } }, req })

/** For every purpose a key of its own, made from the one key of the site. */
const keyFor = (payload: Payload, use: string) => Buffer.from(hkdfSync('sha256', payload.secret, '', `second step: ${use}`, 32))
const sum = (payload: Payload, use: string, text: string) => createHmac('sha256', keyFor(payload, use)).update(text).digest('base64url')
/** The key of a phone as it lies in the database. The number of the account is sealed in, so that it fits no other one. */
function seal(payload: Payload, id: number, key: Uint8Array): string {
  const once = randomBytes(12), cipher = createCipheriv('aes-256-gcm', keyFor(payload, 'keys of phones'), once).setAAD(Buffer.from(String(id)))
  return Buffer.concat([once, cipher.update(key), cipher.final(), cipher.getAuthTag()]).toString('base64')
}
function unseal(payload: Payload, { account: id, sealed }: Held): Buffer | null {
  const all = Buffer.from(sealed, 'base64')
  try {
    const cipher = createDecipheriv('aes-256-gcm', keyFor(payload, 'keys of phones'), all.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(String(id))).setAuthTag(all.subarray(-16))
    return Buffer.concat([cipher.update(all.subarray(12, -16)), cipher.final()])
  } catch { return null }
}
const spareSum = (payload: Payload, id: number, spare: string) => sum(payload, 'spare codes', `${id} ${spare}`)
/** Ten new ones: for the person to keep, and for the database. */
function tenSpares(payload: Payload, id: number) {
  const spares = Array.from({ length: 10 }, () => String(randomInt(1e8)).padStart(8, '0'))
  return { shown: spares.map((s) => `${s.slice(0, 4)} ${s.slice(4)}`), kept: spares.map((s) => spareSum(payload, id, s)) }
}

/** The pass belongs to one account, to the password it has now, and to this one sign-in. */
const passKey = (payload: Payload, user: Account, mark: string) => `${payload.secret}:second step:${user.id}:${mark}:${user.hash}`
function setPass(req: Req, value: string) {
  req.responseHeaders ??= new Headers()
  const ends = value ? { maxAge: PASS_LASTS / 1000 } : { expires: new Date(0) }
  req.responseHeaders.append('Set-Cookie', generateCookie({ name: PASS, value, ...ends, path: '/', httpOnly: true, sameSite: 'Strict', secure: req.payload.collections.users.config.auth.cookies.secure, returnCookieAsObject: false }) as string)
}
/** Whose password was right a moment ago in this browser, if it still has to be followed by a code. */
async function whoWaits(payload: Payload, headers: Headers, req?: Req) {
  const [id, mark, ...stamp] = (parseCookies(headers).get(PASS) ?? '').split('.')
  const user = /^\d{1,9}$/.test(id) && mark ? await payload.db.findOne<Account>({ collection: 'users', where: { id: { equals: Number(id) } }, req }) : null
  const at = user && verifyTime(passKey(payload, user, mark), stamp.join('.'))
  if (!user || !at || Date.now() - at > PASS_LASTS || user.usedPasses?.[mark] || !(await asksFor(payload, user, req))) return null
  return { user, held: await heldFor(payload, user.id, req), mark }
}
/** Until its pass ends a used one is remembered, and that on the account: what was set up can be taken off before then, and the pass would set up another phone. */
const used = (mark: string, before: Account['usedPasses']) => Object.fromEntries([...Object.entries(before ?? {}).filter(([, until]) => until > Date.now()), [mark, Date.now() + PASS_LASTS]])

/** What the page after the password shows: the box for a code, or what has to be set up first. The key comes from the pass, so nothing is stored before a code has proved that the phone has it. */
const newKey = (payload: Payload, mark: string) => createHmac('sha256', keyFor(payload, 'new phones')).update(mark).digest().subarray(0, 20)
export type Door = { is: 'code' } | { is: 'lost' } | { is: 'set-up'; letters: string; link: string }
export async function doorFor(payload: Payload, headers: Headers): Promise<Door | null> {
  const waits = await whoWaits(payload, headers)
  if (!waits) return null
  if (waits.held) return { is: unseal(payload, waits.held) ? 'code' : 'lost' }
  const key = newKey(payload, waits.mark)
  return { is: 'set-up', letters: inLetters(key), link: appLink(appName(), waits.user.email, key) }
}

/** Whether something was decided in the same step before the sign-in: a new password by a link, or the first account. */
export const noteWhatIsKept: CollectionBeforeOperationHook = ({ args, operation, req }) => {
  if (operation === 'resetPassword') req.context.byLink = true
  if (operation === 'resetPassword' || (operation === 'login' && req.transactionID)) req.context.keepIt = true
  return args
}

/** Payload takes a session back when something fails, and stumbles over that in a step of the database which has failed already. So it is told that there is none. */
const orNoSession = <T>(user: Account, work: Promise<T>) => work.catch((e) => { user.sessions = []; throw e })

/** Here Payload has found the password right, or has set a new one, and has written a session which nobody else can see yet. */
export const askSecondStep: CollectionBeforeLoginHook<Account> = async ({ req, user }) => {
  const { payload, context } = req
  if (context.byLink) await noted(req, user, { action: 'new password by link' })
  if (!(await orNoSession(user, asksFor(payload, user, req)))) return
  // The session goes. With it goes that the count of wrong tries has begun anew, because the password would else buy five more
  // codes each time. Only what was decided before stays.
  user.sessions = []
  if (context.keepIt) {
    // The whole account is written, as Payload does it: a list inside it cannot be written alone.
    await payload.db.updateOne({ collection: 'users', id: user.id, data: { ...user, updatedAt: null }, returning: false, req })
    await commitTransaction(req)
  } else await killTransaction(req)
  const now = await payload.db.findOne<Account>({ collection: 'users', where: { id: { equals: user.id } } }), mark = `${context.byLink ? BY_LINK : ''}${randomBytes(16).toString('hex')}`
  if (context.byLink && now?.hash !== user.hash) refuse('Your new password could not be kept. Please open the link once more.', 500)
  setPass(req, `${user.id}.${mark}.${signTime(passKey(payload, now!, mark))}`)
  throw Object.assign(new APIError(context.byLink ? 'Your new password is kept. One more step, and you are signed in.' : 'One more step, and you are signed in.', 202, undefined, true), { secondStep: true })
}
export const noteSignIn: CollectionAfterLoginHook<Account> = ({ req, user }) => noted(req, user, { action: 'signed in' })
/** Not a refusal: the page for the code comes next. */
export const leadOn: CollectionAfterErrorHook = ({ error }) => ((error as { secondStep?: boolean }).secondStep ? { status: 202, response: { message: error.message, secondStep: true } } : undefined)

/** The line about a sign-in is written in the same step. If it cannot be, nobody is signed in. */
const about = (req: Req, user: Account) => ({ area: 'users', document: String(user.id), title: deviceInWords(req.headers.get('user-agent')), user: user.id, userEmail: user.email })
const noted = (req: Req, user: Account, entry: { action: string }) => orNoSession(user, write(req, { ...about(req, user), ...entry })
  .catch(() => refuse('You were not signed in, because this could not be written into the record of changes. Please try again.', 500)))

/** What is thrown in here leaves everything as it was, so a refusal that is to be counted is handed back instead. */
async function inOneStep<T>(req: Req, work: () => Promise<T>): Promise<T> {
  await initTransaction(req)
  try {
    const done = await work()
    await commitTransaction(req)
    return done
  } catch (e) {
    await killTransaction(req)
    throw e
  }
}
/**
 * For one account one thing after the other: its row is held until the end. Of two who send the same code at the same moment
 * the second finds it used, and of twenty tries sent at once each is counted before the next is looked at.
 */
const holding = <T>(req: Req, id: number, work: () => Promise<T>) => inOneStep(req, async () => {
  await req.payload.db.updateOne({ collection: 'users', id, data: { loginAttempts: { $inc: 0 }, updatedAt: null }, returning: false, req })
  return work()
})

/**
 * Looks at a code and writes down what came of it. Hands back why it was refused, or nothing. A wrong code counts like a wrong
 * password, with the same rule for a device that is known. But five tries every quarter of an hour would hit the right figures
 * within a year or two. So the wait doubles with every five in a row, up to sixteen hours, for each known device by itself and
 * for all others together. Whoever gets that far knows the password, and with a new one the waiting ends.
 */
async function lookAt(req: Req, user: Account, held: Held, typed: string, pass?: string): Promise<string | undefined> {
  const { payload } = req, { maxLoginAttempts: most, lockTime } = payload.collections.users.config.auth
  const { device, keptOut, letThrough } = atTheDoor(payload, user, req.headers, pass?.startsWith(BY_LINK))
  const of = sum(payload, 'passwords', user.hash ?? ''), who = device ? String(device) : 'others', by = held.wrong?.by ?? {}
  if (held.wrong?.of !== of) for (const k in by) by[k].until = 0
  const { [who]: before = { times: 0, until: 0 }, ...rest } = by
  if (before.until > Date.now()) {
    const until = `until ${momentInWords(new Date(before.until).toISOString())}, India time`
    return device ? `Too many wrong codes were typed on this device. It has to wait ${until}. If your phone is lost or its codes are not taken, another owner can take the second step off your account.`
      : `Too many wrong codes were typed for this account on devices it does not know. Such a device has to wait ${until}. If that was not you, somebody knows your password: choose a new one with “Forgot password?” on the sign-in page.`
  }
  if (keptOut || (closed(user.lockUntil) && !letThrough)) return CLOSED
  const key = unseal(payload, held), code = figures(typed)
  if (!key) return NEW_KEY
  if (code.length !== 6 && code.length !== 8) return NO_CODE
  const at = code.length === 6 ? whenOf(key, code, held.last) : null, spares = held.spares.filter((s) => s !== spareSum(payload, user.id, code))
  const right = at !== null || spares.length < held.spares.length

  const tries = right ? 0 : letThrough || user.lockUntil ? 1 : (user.loginAttempts ?? 0) + 1
  Object.assign(user, { loginAttempts: tries, lockUntil: tries >= most ? new Date(Date.now() + lockTime).toISOString() : null, ...(letThrough ? { strangersLockedUntil: user.lockUntil } : {}) })
  const { loginAttempts, lockUntil, strangersLockedUntil } = user, times = before.times + 1
  await payload.db.updateOne({ collection: 'users', id: user.id, data: { loginAttempts, lockUntil, strangersLockedUntil, updatedAt: null }, returning: false, req })
  const wrong = { of, by: right ? rest : { ...rest, [who]: { times, until: times % most ? 0 : Date.now() + lockTime * 2 ** Math.min(times / most - 1, 6) } } }
  await payload.db.updateOne({ collection: 'second-steps', id: held.id, data: { wrong, ...(right ? { spares, last: at ?? held.last } : {}) }, returning: false, req })
  if (right) return
  await write(req, { ...about(req, user), action: 'wrong code refused' })
  return code.length === 8 ? WRONG_SPARE : wrongCode()
}

/** The rest of a sign-in, as Payload does it after the password: a session, a token, and what the house has to do then. The pass is used up with it, in the same write of the account. */
async function letIn(req: Req, user: Account, mark: string) {
  const { payload } = req, collectionConfig = payload.collections.users.config, all = Object.assign(user, { usedPasses: used(mark, user.usedPasses) }) as never
  const { sid } = await addSessionToUser({ collectionConfig, payload, req, user: all })
  const { token } = await jwtSign({ fieldsToSign: getFieldsToSign({ collectionConfig, email: user.email, sid, user: all }), secret: payload.secret, tokenExpiration: collectionConfig.auth.tokenExpiration })
  req.user = all
  for (const hook of collectionConfig.hooks.afterLogin) await hook({ collection: collectionConfig, context: req.context, req, token, user: all })
  setPass(req, '')
  req.responseHeaders!.append('Set-Cookie', generatePayloadCookie({ collectionAuthConfig: collectionConfig.auth, cookiePrefix: payload.config.cookiePrefix, token }) as string)
}

const typedIn = async (req: Req) => { await addDataAndFileToRequest(req); const code = (req.data as { code?: unknown } | null | undefined)?.code; return typeof code === 'string' ? code : '' }
const answer = (body: object) => Response.json(body, { headers: { 'cache-control': 'no-store' } })
/** A refusal comes no sooner than a second after the question, and says the same to whoever watches the clock. */
const orRefuse = async <T extends object>(from: number, done: T | { no: string; status?: number }): Promise<T> => { if (!('no' in done)) return done; await notBefore(from); return refuse(done.no, done.status) }

const enter: Endpoint['handler'] = async (req) => {
  const from = Date.now(), typed = await typedIn(req), waits = await whoWaits(req.payload, req.headers)
  if (!waits) return refuse(AGAIN, 403)
  const { left } = await orRefuse(from, await holding(req, waits.user.id, async () => {
    // Once more, now that nobody else can change it.
    const now = await whoWaits(req.payload, req.headers, req)
    if (!now?.held) return { no: AGAIN, status: 403 }
    const no = await lookAt(req, now.user, now.held, typed, now.mark)
    if (no) return { no }
    await letIn(req, now.user, now.mark)
    return { left: figures(typed).length === 8 ? now.held.spares.length - 1 : undefined }
  }))
  return answer({ message: 'You are signed in.', left })
}

/** Nothing is guessed here, because the page shows the key. So a slip is no wrong try. */
const setUp: Endpoint['handler'] = async (req) => {
  const from = Date.now(), typed = await typedIn(req), waits = await whoWaits(req.payload, req.headers)
  if (!waits) return refuse(AGAIN, 403)
  const { spares } = await orRefuse(from, await holding(req, waits.user.id, async () => {
    const now = await whoWaits(req.payload, req.headers, req)
    if (!now || now.held) return { no: AGAIN, status: 403 }
    const { user, mark } = now, key = newKey(req.payload, mark), last = whenOf(key, figures(typed), 0)
    if (last === null) return { no: figures(typed).length === 6 ? WRONG_YET : NO_CODE }
    const { shown, kept } = tenSpares(req.payload, user.id)
    await req.payload.db.create({ collection: 'second-steps', data: { account: user.id, sealed: seal(req.payload, user.id, key), last, spares: kept }, req })
    await noted(req, user, { action: 'second step set up' })
    await letIn(req, user, mark)
    return { spares: shown }
  }))
  return answer({ message: 'You are signed in.', spares })
}

/** What somebody who is signed in does with a second step: their own with a code, an owner somebody else's without. */
async function change(req: Req, id: number, work: (held: Held, user: Account) => Promise<object>) {
  const from = Date.now(), typed = await typedIn(req)
  return answer(await orRefuse(from, await holding(req, id, async () => {
    const held = await heldFor(req.payload, id, req), user = await req.payload.db.findOne<Account>({ collection: 'users', where: { id: { equals: id } }, req })
    if (!held || !user) return { no: 'There is no second step on this account.', status: 404 }
    const no = req.user?.id === id ? await lookAt(req, user, held, typed) : undefined
    return no ? { no } : work((await heldFor(req.payload, id, req))!, user)
  })))
}
const drop = (req: Req, id: number) => req.payload.db.deleteMany({ collection: 'second-steps', where: { account: { equals: id } }, req })
/** On a lost phone the admin can still be open. So every sign-in of this account ends with it, but for the window in which somebody does it themselves. */
async function giveUp(req: Req, user: Account) {
  const here = req.user?.id === user.id ? (req.user as { _sid?: string })._sid : null
  await drop(req, user.id)
  await req.payload.db.updateOne({ collection: 'users', id: user.id, data: { ...user, sessions: (user.sessions ?? []).filter((s) => s.id === here), updatedAt: null }, returning: false, req })
  await write(req, { action: 'second step taken off', area: 'users', document: String(user.id) })
}
const newSpares: Endpoint['handler'] = async (req) => {
  if (!req.user) return refuse('Please sign in.')
  const id = Number(req.user.id)
  return change(req, id, async (held) => {
    const { shown, kept } = tenSpares(req.payload, id)
    await req.payload.db.updateOne({ collection: 'second-steps', id: held.id, data: { spares: kept }, returning: false, req })
    await write(req, { action: 'new spare codes', area: 'users', document: String(id) })
    return { spares: shown }
  })
}
const takeOff: Endpoint['handler'] = async (req) => {
  const id = Number(req.routeParams?.id) || 0
  if (req.user?.id !== id && roleOf(req) !== 'owner') return refuse('Only the owner can take the second step off somebody else’s account.', 403)
  return change(req, id, async (_, user) => {
    await giveUp(req, user)
    return { message: 'The second step is off this account. It is set up anew at the next sign-in.' }
  })
}
export const secondStepDoors: Endpoint[] = [
  { path: '/second-step', method: 'post', handler: enter },
  { path: '/second-step/set-up', method: 'post', handler: setUp },
  { path: '/second-step/leave', method: 'post', handler: (req) => { setPass(req, ''); return answer({ message: 'Sign in again.' }) } },
  { path: '/second-step/spare-codes', method: 'post', handler: newSpares },
  { path: '/:id/second-step/take-off', method: 'post', handler: takeOff },
]

/** For a house whose only owner has lost the phone (scripts/owner-link.ts). Both say whether there was a second step. */
export async function hasSecondStep(payload: Payload, email: string): Promise<boolean> {
  const user = await account(payload, email)
  return Boolean(user && (await heldFor(payload, user.id)))
}
export async function lostPhone(payload: Payload, email: string): Promise<boolean> {
  const id = (await account(payload, email))?.id, req = await createLocalReq({}, payload)
  return id !== undefined && holding(req, id, async () => {
    const user = await payload.db.findOne<Account>({ collection: 'users', where: { id: { equals: id } }, req })
    if (!user || !(await heldFor(payload, id, req))) return false
    await giveUp(req, user)
    return true
  })
}

/** What was set up is forgotten as soon as somebody is no longer asked, so that nobody is ever asked for a phone they gave away long ago. */
async function forgetUnasked(req: Req, who: Who) {
  if (who === 'everybody') return
  const owners = who === 'owner' ? (await req.payload.db.find<Account>({ collection: 'users', where: { role: { equals: 'owner' } }, pagination: false, req })).docs.map((u) => u.id) : []
  await req.payload.db.deleteMany({ collection: 'second-steps', where: owners.length ? { account: { not_in: owners } } : {}, req })
}
export const forgetWithRole: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => { if (operation === 'update' && doc.role !== previousDoc?.role) await forgetUnasked(req, await whoIsAsked(req.payload, req)); return doc }
export const forgetWithAccount: CollectionAfterDeleteHook = async ({ id, doc, req }) => { await drop(req, Number(id)); return doc }
async function nowAsked(req: Req, who: Who, at?: string) {
  await forgetUnasked(req, who)
  await write(req, { ...(at ? { at } : {}), action: `second step for ${who === 'owner' ? 'the owner' : who}`, area: 'site-settings', document: 'site-settings' })
}
export const noteWhoIsAsked: GlobalAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const who = (doc.secondStep ?? 'nobody') as Who
  if (who !== (previousDoc?.secondStep ?? 'nobody')) await nowAsked(req, who, doc.updatedAt)
  return doc
}
/** For a house in which nobody can set it up (scripts/owner-link.ts). Only this one box is written: another one that is not right any more would refuse the whole form, and nobody could sign in to mend it. */
export async function askNobody(payload: Payload) {
  const req = await createLocalReq({}, payload)
  await inOneStep(req, async () => {
    await payload.db.updateGlobal({ slug: 'site-settings', data: { secondStep: 'nobody' }, req })
    await nowAsked(req, 'nobody')
  })
}
