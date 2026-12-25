/**
 * pnpm owner:link name@example.com
 * Prints a link with which that person sets their own password: the owner of a new site, or somebody who lost theirs.
 * It works once, for a day. Whoever has the link has the account, so it goes to that person alone.
 */
import config from '@payload-config'
import { getPayload } from 'payload'
import { thisIsForTheLiveSite } from '../src/lib/liveDatabase'
import { ownerLink } from '../src/lib/ownerLink'

const email = process.argv.slice(2).find((a) => a.includes('@'))
if (!email) { console.error('Say for whom: pnpm owner:link name@example.com'); process.exit(1) }
thisIsForTheLiveSite()
const payload = await getPayload({ config })
try {
  const { link, made } = await ownerLink(payload, email, process.env.NEXT_PUBLIC_SITE_URL || '')
  console.log(`${made ? 'The owner’s account has been made.' : 'The account is known.'} This link sets its password. It works once, for a day:\n${link}`)
  process.exit(0)
} catch (e) {
  // A database gives its reason in the cause, behind the question that failed.
  const { message, cause } = e as Error & { cause?: Error }
  console.error(cause?.message ?? message)
  process.exit(1)
}
