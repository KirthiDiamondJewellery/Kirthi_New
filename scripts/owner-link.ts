/**
 * pnpm owner:link name@example.com
 * Prints a link with which that person sets their own password: the owner of a new site, or somebody who lost theirs.
 * It works once, for a day. Whoever has the link has the account, so it goes to that person alone.
 *
 * pnpm owner:link name@example.com lost-phone
 * Takes the second step off as well and ends every sign-in, for an owner who has lost the phone and has no other owner to do it.
 *
 * pnpm owner:link name@example.com no-second-step
 * Asks nobody in the house for a second step any more, for an owner who cannot set it up at all.
 */
import config from '@payload-config'
import { getPayload } from 'payload'
import { thisIsForTheLiveSite } from '../src/lib/liveDatabase'
import { ownerLink } from '../src/lib/ownerLink'
import { hasSecondStep, lostPhone } from '../src/lib/secondStep'

const said = process.argv.slice(2).map((a) => a.trim()).filter((a) => a && !a.endsWith('owner-link.ts')), email = said.find((a) => a.includes('@')), more = said.filter((a) => a !== email).join(' ')
if (!email) { console.error('Say for whom: pnpm owner:link name@example.com'); process.exit(1) }
if (more && !['lost-phone', 'no-second-step'].includes(more)) { console.error(`“${more}” is not known. After the address can stand lost-phone or no-second-step.`); process.exit(1) }
thisIsForTheLiveSite()
const payload = await getPayload({ config })
try {
  const { link, made } = await ownerLink(payload, email, process.env.NEXT_PUBLIC_SITE_URL || '')
  if (more === 'no-second-step') {
    await payload.updateGlobal({ slug: 'site-settings', data: { secondStep: 'nobody' } })
    console.log('Nobody is asked for a second step any more, and what was set up is forgotten. An owner can switch it on again in the site settings.')
  }
  if (more === 'lost-phone') console.log((await lostPhone(payload, email)) ? 'The second step is off this account, and it is signed out everywhere. It is set up anew at the next sign-in.' : 'There was no second step on this account.')
  console.log(`${made ? 'The owner’s account has been made.' : 'The account is known.'} This link sets its password. It works once, for a day:\n${link}`)
  if (await hasSecondStep(payload, email)) console.log(`After it the site asks for the code from the phone. If the phone is lost: pnpm owner:link ${email} lost-phone`)
  process.exit(0)
} catch (e) {
  // A database gives its reason in the cause, behind the question that failed.
  const { message, cause } = e as Error & { cause?: Error }
  console.error(cause?.message ?? message)
  process.exit(1)
}
