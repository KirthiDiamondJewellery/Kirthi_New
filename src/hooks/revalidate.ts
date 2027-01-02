import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook } from 'payload'
import { savesDraft } from '@/lib/draftSave'

/**
 * Published changes appear within seconds, without a deploy. Outside Next (tests, scripts) this is a no-op.
 * A page that somebody asks for while the change is being stored still reads the old state, and Next.js keeps it as if it
 * were newer than the change, for five minutes or longer. So a little later everything is made new once more.
 * The address of one page stands alone, as Next.js wants it. With a type beside it, it would fit no page, and nobody would say so.
 */
export async function refresh(path = '/', type: 'page' | 'layout' | undefined = path === '/' ? 'layout' : undefined) {
  try {
    const { revalidatePath } = await import('next/cache'), { after } = await import('next/server')
    revalidatePath(path, type)
    after(async () => { await new Promise((done) => setTimeout(done, 5000)); revalidatePath(path, type) })
  } catch {
    /* not running inside Next */
  }
}

/** The pages on which a price follows the gold rate, named by their folder. A name without the group in brackets fits no page, and Next.js says nothing. */
export const PRICED = '/(frontend)/shop/[slug]'
export const refreshPrices = () => refresh(PRICED, 'page')

export const revalidateOnChange: CollectionAfterChangeHook = async ({ doc, req }) => {
  // Saving a draft changes nothing a visitor can see, so nothing is refreshed. Anything else is published, taken down, or put in the trash.
  if (savesDraft(req, doc._status)) return doc
  await refresh()
  return doc
}
export const revalidateOnDelete: CollectionAfterDeleteHook = async ({ doc }) => {
  await refresh()
  return doc
}
/** What a visitor can see of the gold rate: the prices, and whether a piece can be bought, which waits while a reading is held. The rate is read eleven times a day, and most readings change none of it. */
const SEEN = ['rate22', 'rate18', 'rate24', 'rateDate', 'keepDays', 'heldRate22']
export const revalidateGlobal: GlobalAfterChangeHook = async ({ doc, previousDoc, global }) => {
  if (global.slug === 'verification') return doc
  if (global.slug !== 'gold-rate') await refresh()
  else if (SEEN.some((k) => doc[k] !== previousDoc?.[k])) await refreshPrices()
  return doc
}
