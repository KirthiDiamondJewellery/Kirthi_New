/** pnpm load:addresses  Puts the addresses of the old site under Redirects. It can be run again: nothing is written twice. */
import config from '@payload-config'
import { getPayload } from 'payload'
import { thisIsForTheLiveSite } from '../src/lib/liveDatabase'
import { loadOldAddresses } from '../src/lib/loadOldAddresses'

thisIsForTheLiveSite()
const { added, kept } = await loadOldAddresses(await getPayload({ config }))
console.log(`${added.length} old addresses added, ${kept.length} left as they are.`)
process.exit(0)
