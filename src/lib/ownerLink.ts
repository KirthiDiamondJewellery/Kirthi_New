import { randomBytes } from 'node:crypto'
import type { Payload } from 'payload'
import { sendMail } from './mailFoot'
import { noteProblem } from './problems'

const DAY = 24 * 3600_000
/** Between two mails with the same link, and at least between any two. */
export const TEN_MINUTES = 10 * 60_000
/**
 * What the page for a forgotten password says. Everybody reads the same, so it has to be true for everybody: with an
 * account and without, and when the mail does not go out.
 */
export const forgotten = (mails: boolean) => {
  const ask = 'the owner for a new password. If you are the owner, ask whoever looks after the site.'
  return mails
    ? { forgotPasswordEmailInstructions: 'Give the address you sign in with. If it has an account, a link comes by mail with which you choose a new password.', emailSent: 'Look in your mail', checkYourEmailForPasswordReset: `If this address has an account, a link is on its way. It works once, for a day. Look among the unwanted mail too. If none has come in ten minutes, ask ${ask}` }
    : { forgotPasswordEmailInstructions: `This site sends no mail yet, so no link can come. Ask ${ask}`, emailSent: 'No mail was sent', checkYourEmailForPasswordReset: `This site sends no mail yet. Ask ${ask}` }
}

const linkTo = (site: string, token: string) => `${site.replace(/\/$/, '')}/admin/reset/${token}`

/**
 * A link with which a person sets their own password. It works once, for a day.
 * On a new site it also makes the owner's account, so that nobody can take it by arriving first. Later it is the way
 * back in for somebody whose password is lost. It never changes what a person may do.
 */
export async function ownerLink(payload: Payload, email: string, site: string): Promise<{ link: string; made: boolean }> {
  const address = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new Error(`“${email}” is not an e-mail address.`)
  if (!/^https?:\/\//.test(site)) throw new Error('The address of the site is not set (NEXT_PUBLIC_SITE_URL).')
  const known = (await payload.count({ collection: 'users', where: { email: { equals: address } } })).totalDocs > 0
  if (!known) {
    if ((await payload.count({ collection: 'users', where: { role: { equals: 'owner' } } })).totalDocs) throw new Error('There is no account with this address. This site has an owner, who adds people in the admin under Settings, Users.')
    await payload.create({ collection: 'users', data: { email: address, password: randomBytes(24).toString('base64url'), role: 'owner' } })
  }
  const token = await payload.forgotPassword({ collection: 'users', data: { email: address }, disableEmail: true, expiration: DAY })
  if (!token) throw new Error('No link could be made.')
  return { link: linkTo(site, token), made: !known }
}

/**
 * The same link by mail, for somebody who has forgotten their password. Anybody can ask for it in their name. So a link
 * that still works is never replaced, and it is sent again only after ten minutes, then after twenty and so on: nine
 * mails in a day at most, however often a stranger asks.
 */
export async function mailLink(payload: Payload, email: string, site: string): Promise<void> {
  type Account = { id: number; email: string; resetPasswordToken?: string | null; resetPasswordExpiration?: string | null; resetPasswordRequestedAt?: string | null }
  const user = await payload.db.findOne<Account>({ collection: 'users', where: { email: { equals: email.trim().toLowerCase() } } })
  if (!user) return
  const now = Date.now(), at = (day?: string | null) => (day ? Date.parse(day) : 0)
  const until = at(user.resetPasswordExpiration), sent = at(user.resetPasswordRequestedAt), works = user.resetPasswordToken && until > now
  if (now - sent < Math.max(TEN_MINUTES, works ? sent - (until - DAY) : 0)) return
  const link = { resetPasswordToken: works ? user.resetPasswordToken : randomBytes(20).toString('hex'), resetPasswordExpiration: new Date(works ? until : now + DAY).toISOString() }
  // Of several who ask in the same moment, only the one whose note is taken sends the mail.
  const mine = await payload.db.updateOne({
    collection: 'users', options: { atomic: true }, data: { ...link, resetPasswordRequestedAt: new Date(now).toISOString() },
    where: { and: [{ id: { equals: user.id } }, { resetPasswordRequestedAt: user.resetPasswordRequestedAt ? { equals: user.resetPasswordRequestedAt } : { exists: false } }] },
  })
  if (!mine) return
  const url = linkTo(site, link.resetPasswordToken!)
  const end = new Date(link.resetPasswordExpiration).toLocaleString('en-IN', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
  try {
    if (!process.env.SMTP_HOST) throw new Error('No mail server is set up.')
    await sendMail(payload, {
      to: user.email, subject: 'A new password for the Kirthi admin',
      html: `<p>Somebody asked for a new password for this address. If it was you, choose one here:</p><p><a href="${url}">${url}</a></p><p>The link works once, until ${end}, India time.</p><p>If it was not you, there is nothing to do. Your password stays as it is.</p>`,
    })
  } catch (e) {
    await noteProblem(Object.assign(new Error('A link for a new password could not be sent by mail.'), { code: (e as { code?: string }).code }), { page: '/admin/forgot', path: '/admin/forgot' })
  }
}
