import type { CollectionBeforeChangeHook, Field, GlobalBeforeChangeHook, PayloadRequest } from 'payload'
import { APIError } from 'payload'
import { roleOf } from '@/access'
import { DEFAULT_BANNED, scanDocument } from '@/lib/bannedVocabulary'
import { collectUploads } from '@/lib/collectUploads'
import { readLive } from '@/lib/live'
import { provenanceProblems } from '@/lib/mediaRules'
import { quoteProblem, testimonialsIn } from '@/lib/testimonials'

async function bannedList(req: PayloadRequest): Promise<string[]> {
  try {
    const g = await req.payload.findGlobal({ slug: 'banned-vocabulary', req, overrideAccess: true })
    const terms = ((g as { terms?: { term?: string }[] }).terms ?? []).map((t) => t.term ?? '').filter(Boolean)
    return terms.length ? terms : DEFAULT_BANNED
  } catch {
    return DEFAULT_BANNED
  }
}

/** Runs every rule that guards publishing. Throws one message that lists everything to fix, in plain words. */
export async function checkPublishable(req: PayloadRequest, fields: Field[], data: Record<string, unknown>, opts: { consent?: boolean } = {}) {
  const problems: string[] = []
  if (roleOf(req) === 'contributor') problems.push('Contributors can save drafts. Ask an editor or the owner to publish.')

  for (const hit of scanDocument(data, await bannedList(req))) problems.push(`The house does not use “${hit.term}” (found in ${hit.path}).`)

  const ids = collectUploads(fields, data)
  if (ids.length) {
    const found = await req.payload.find({ collection: 'media', where: { id: { in: ids } }, limit: ids.length, depth: 0, req, overrideAccess: true })
    for (const m of found.docs) {
      const issues = provenanceProblems(m as never)
      if (issues.length) problems.push(`“${(m as { filename?: string }).filename ?? m.id}” cannot be shown yet: ${issues.join(' ')}`)
    }
  }

  const quoted = testimonialsIn(data)
  if (quoted.length) {
    const found = await req.payload.find({ collection: 'testimonials', where: { id: { in: quoted } }, limit: quoted.length, depth: 0, req, overrideAccess: true })
    for (const q of found.docs) { const p = quoteProblem(q); if (p) problems.push(p) }
  }

  if (opts.consent) {
    const c = data.consent as { confirmed?: boolean; document?: unknown } | undefined
    if (!c?.confirmed || !c.document) problems.push('Consent to publish must be confirmed, with the consent document attached.')
  }

  if (problems.length) throw new APIError(`This cannot be published yet. ${problems.join(' ')}`, 400, { problems }, true)
}

export const publishRules =
  (opts: { consent?: boolean; always?: boolean } = {}): CollectionBeforeChangeHook =>
  async ({ data, req, collection, originalDoc }) => {
    const live = originalDoc?.id && collection.versions?.drafts ? await readLive(req, collection.slug, originalDoc.id) : null
    // A contributor writes drafts. Anything already on the site is changed, or taken down, by an editor or the owner.
    if (roleOf(req) === 'contributor' && live && req.query?.draft !== 'true' && !req.context?.internal)
      throw new APIError('This is published. Contributors can save a draft of a change; an editor or the owner publishes or unpublishes it.', 403, undefined, true)
    if (opts.always || data._status === 'published') await checkPublishable(req, collection.fields, { ...(originalDoc ?? {}), ...data }, opts)
    return data
  }

/** Settings pages go live the moment they are saved, so every save is checked. */
export const globalPublishRules: GlobalBeforeChangeHook = async ({ data, req, global, originalDoc }) => {
  await checkPublishable(req, global.fields, { ...(originalDoc ?? {}), ...data })
  return data
}
