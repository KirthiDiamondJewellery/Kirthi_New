import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, CollectionBeforeChangeHook } from 'payload'
import { normalisePath } from '@/lib/redirects'
import { isFrame } from '@/lib/slug'

/**
 * Once a document has been published its address is remembered. If the slug later changes,
 * the old address redirects to the new one, and any redirect that pointed at the old address
 * is moved to the new one so that nothing ever takes two hops.
 */
export const rememberPublishedSlug: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  if (data._status === 'published') data.publishedSlug = data.slug ?? originalDoc?.slug
  return data
}

export const redirectOnSlugChange =
  (pathFor: (slug: string) => string): CollectionAfterChangeHook =>
  async ({ doc, previousDoc, collection, req }) => {
    const before = previousDoc?.publishedSlug as string | undefined
    const after = doc.slug as string | undefined
    if (!before || !after || before === after || doc._status !== 'published' || doc.deletedAt) return doc
    // The Boutique, The Journal and Contact stay where they are, and go on with their standard words.
    if (collection.slug === 'pages' && isFrame(before)) return doc
    const from = normalisePath(pathFor(before))
    const to = normalisePath(pathFor(after))
    const { payload } = req
    // Another page may have been given that address since. It keeps it.
    if ((await payload.count({ collection: collection.slug as 'pieces', where: { and: [{ slug: { equals: before } }, { id: { not_equals: doc.id } }, { _status: { equals: 'published' } }] }, req, overrideAccess: true })).totalDocs) return doc
    const pointing = await payload.find({ collection: 'redirects', where: { to: { equals: from } }, limit: 200, req, overrideAccess: true })
    for (const r of pointing.docs) await payload.update({ collection: 'redirects', id: r.id, data: { to }, req, overrideAccess: true, context: { skipChecks: true } })
    await payload.delete({ collection: 'redirects', where: { from: { equals: to } }, req, overrideAccess: true })
    const existing = await payload.find({ collection: 'redirects', where: { from: { equals: from } }, limit: 1, req, overrideAccess: true })
    if (existing.docs[0]) await payload.update({ collection: 'redirects', id: existing.docs[0].id, data: { to, gone: false }, req, overrideAccess: true, context: { skipChecks: true } })
    else await payload.create({ collection: 'redirects', data: { from, to, permanent: true, note: 'Created automatically when the address changed.' }, req, overrideAccess: true, context: { skipChecks: true } })
    return doc
  }

/** A page published at an address always wins: any old redirect away from that address is removed. */
export const clearRedirectAt =
  (pathFor: (slug: string) => string): CollectionAfterChangeHook =>
  async ({ doc, req }) => {
    if (doc._status === 'published' && !doc.deletedAt && doc.slug) await req.payload.delete({ collection: 'redirects', where: { from: { equals: normalisePath(pathFor(doc.slug)) } }, req, overrideAccess: true })
    return doc
  }

/** When a client's story is deleted, the addresses it had before go with it: there may be a name in them. */
export const forgetAddresses =
  (pathFor: (slug: string) => string): CollectionAfterDeleteHook =>
  async ({ doc, req }) => {
    const to = [doc.publishedSlug, doc.slug].filter(Boolean).map((s) => normalisePath(pathFor(s)))
    if (to.length) await req.payload.delete({ collection: 'redirects', where: { to: { in: to } }, req, overrideAccess: true })
    return doc
  }
