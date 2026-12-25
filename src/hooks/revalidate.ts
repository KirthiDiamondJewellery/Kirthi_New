import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook } from 'payload'
import { savesDraft } from '@/lib/draftSave'

/** Published changes appear within seconds, without a deploy. Outside Next (tests, scripts) this is a no-op. */
async function refresh() {
  try {
    const { revalidatePath } = await import('next/cache')
    revalidatePath('/', 'layout')
  } catch {
    /* not running inside Next */
  }
}

export const revalidateOnChange: CollectionAfterChangeHook = async ({ doc, req }) => {
  // Saving a draft changes nothing a visitor can see, so nothing is refreshed. Anything else is published or taken down.
  if (savesDraft(req, doc._status)) return doc
  await refresh()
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
