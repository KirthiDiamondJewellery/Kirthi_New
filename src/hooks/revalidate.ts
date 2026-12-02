import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook } from 'payload'

/** Published changes appear within seconds, without a deploy. Outside Next (tests, scripts) this is a no-op. */
async function refresh() {
  try {
    const { revalidatePath } = await import('next/cache')
    revalidatePath('/', 'layout')
  } catch {
    /* not running inside Next */
  }
}

export const revalidateOnChange: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  // Saving a draft changes nothing a visitor can see, so nothing is refreshed.
  if (req.query?.draft === 'true' || req.query?.autosave === 'true') return doc
  if (doc._status === undefined || doc._status === 'published' || previousDoc?._status === 'published') await refresh()
  return doc
}
export const revalidateOnDelete: CollectionAfterDeleteHook = async ({ doc }) => {
  await refresh()
  return doc
}
export const revalidateGlobal: GlobalAfterChangeHook = async ({ doc }) => {
  await refresh()
  return doc
}
