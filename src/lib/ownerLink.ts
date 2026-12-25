import { randomBytes } from 'node:crypto'
import type { Payload } from 'payload'

const HOURS = 24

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
    if ((await payload.count({ collection: 'users', where: { role: { equals: 'owner' } } })).totalDocs) throw new Error('This site has an owner, who adds people in the admin under Settings, Users.')
    await payload.create({ collection: 'users', data: { email: address, password: randomBytes(24).toString('base64url'), role: 'owner' } })
  }
  const token = await payload.forgotPassword({ collection: 'users', data: { email: address }, disableEmail: true, expiration: HOURS * 3600_000 })
  if (!token) throw new Error('No link could be made.')
  return { link: `${site.replace(/\/$/, '')}/admin/reset/${token}`, made: !known }
}
