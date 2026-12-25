import { APIError, type CollectionBeforeChangeHook, type CollectionBeforeDeleteHook } from 'payload'
import { usageOf } from '@/lib/mediaUsage'

type Library = 'authors' | 'testimonials'

/**
 * An article without its author, or a page with a hole where a client's words stood, is not what anybody means by
 * deleting. Like a picture that is in use, they go once nothing needs them any more, and whoever tries is told where that is.
 */
const refuse = async (library: Library, id: number | string, req: Parameters<CollectionBeforeDeleteHook>[0]['req']) => {
  const used = await usageOf(req.payload, library, id, req)
  if (used.length) throw new APIError(`This is in use and cannot be deleted. ${library === 'authors' ? 'Choose another author first for' : 'Take it out first of'}: ${used.slice(0, 8).map((u) => u.title).join(', ')}${used.length > 8 ? ` and ${used.length - 8} more` : ''}.`, 400, { used }, true)
}
export const notWhileUsed = (library: Library) => ({
  beforeDelete: [(async ({ id, req }) => refuse(library, id, req)) satisfies CollectionBeforeDeleteHook],
  beforeChange: [(async ({ data, originalDoc, req }) => {
    if (data.deletedAt && originalDoc?.id && !originalDoc.deletedAt) await refuse(library, originalDoc.id, req)
    return data
  }) satisfies CollectionBeforeChangeHook],
})
