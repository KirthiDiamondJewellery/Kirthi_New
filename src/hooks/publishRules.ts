import type { CollectionBeforeChangeHook, Field, GlobalBeforeChangeHook, GlobalConfig, PayloadRequest } from 'payload'
import { APIError } from 'payload'
import { roleOf } from '@/access'
import { DEFAULT_WORDS, scanDocument } from '@/lib/bannedVocabulary'
import { collectUploads } from '@/lib/collectUploads'
import { savesDraft } from '@/lib/draftSave'
import { dayInWords } from '@/lib/india'
import { readLive } from '@/lib/live'
import { type MediaLike, originalProblems, provenanceProblems } from '@/lib/mediaRules'
import { placeOf } from '@/lib/placeOf'
import { quoteProblem, testimonialsIn } from '@/lib/testimonials'

type Word = { term: string; useInstead?: string | null }
/** The words the house does not use, each with what it says instead. */
async function wordsNotUsed(req: PayloadRequest): Promise<Word[]> {
  try {
    const { terms } = await req.payload.findGlobal({ slug: 'banned-vocabulary', req, overrideAccess: true })
    const words = ((terms ?? []) as Word[]).filter((w) => w.term)
    return words.length ? words : DEFAULT_WORDS
  } catch {
    return DEFAULT_WORDS
  }
}

/** One sentence for each word found: the word, every place it stands in, and what to write instead. Nothing is changed by itself. */
export async function wordProblems(req: PayloadRequest, fields: Field[], data: Record<string, unknown>): Promise<string[]> {
  const words = await wordsNotUsed(req)
  const places = new Map<string, Set<string>>()
  for (const hit of scanDocument(data, words.map((w) => w.term))) places.set(hit.term, (places.get(hit.term) ?? new Set()).add(placeOf(fields, data, hit.path)))
  return [...places].map(([term, at]) => {
    const instead = words.find((w) => w.term.trim().toLowerCase() === term)?.useInstead?.trim()
    return `The house does not use “${term}”. It stands in: ${[...at].join('; ')}.${instead ? ` Write instead: ${instead}.` : ''}`
  })
}

/** Runs every rule that guards publishing. Throws one message that lists everything to fix, in plain words. */
export async function checkPublishable(req: PayloadRequest, fields: Field[], data: Record<string, unknown>, opts: { consent?: boolean } = {}) {
  const problems: string[] = []
  if (roleOf(req) === 'contributor') problems.push('Contributors can save drafts. Ask an editor or the owner to publish.')

  problems.push(...(await wordProblems(req, fields, data)))

  const ids = collectUploads(fields, data), extended: string[] = []
  if (ids.length) {
    // The pictures themselves, the poster frame of each film, and the original of each picture that was extended.
    const read = async (wanted: unknown[]) => (await req.payload.find({ collection: 'media', where: { id: { in: [...new Set(wanted.filter(Boolean))] } }, limit: 0, pagination: false, depth: 0, req, overrideAccess: true })).docs as MediaLike[]
    const items = await read(ids), next = await read(items.flatMap((m) => [m.poster, m.sourceOriginal])), beneath = [...next, ...(await read(next.map((m) => m.sourceOriginal)))]
    const name = (m: MediaLike) => `“${m.filename ?? m.id}”`
    for (const m of items) {
      if (m.provenance === 'ai-extended') extended.push(name(m))
      const issues = provenanceProblems(m)
      if (issues.length) problems.push(`${name(m)} cannot be shown yet: ${issues.join(' ')}`)
      const poster = beneath.find((b) => b.id === m.poster), still = poster ? provenanceProblems(poster) : []
      if (still.length) problems.push(`${name(poster!)}, the poster frame of ${name(m)}, cannot be shown yet: ${still.join(' ')}`)
      for (const made of poster ? [m, poster] : [m]) {
        const original = beneath.find((b) => b.id === made.sourceOriginal), from = original ? originalProblems(original) : []
        if (from.length) problems.push(`${name(made)} cannot be shown because of its original, ${name(original!)}: ${from.join(' ')}`)
      }
    }
  }

  const quoted = testimonialsIn(data)
  if (quoted.length) {
    const found = await req.payload.find({ collection: 'testimonials', where: { id: { in: quoted } }, limit: quoted.length, depth: 0, req, overrideAccess: true })
    for (const q of found.docs) { const p = quoteProblem(q); if (p) problems.push(p) }
  }

  if (opts.consent) {
    const c = data.consent as { confirmed?: boolean; document?: unknown; coversAi?: boolean; takenBackOn?: string | null } | undefined
    if (c?.takenBackOn) problems.push(`The client took back their consent on ${dayInWords(c.takenBackOn)}. If they have signed a new paper, choose it and clear that date.`)
    else if (!c?.confirmed || !c.document) problems.push('Consent to publish must be confirmed, with the consent document attached.')
    if (extended.length && !c?.coversAi) problems.push(`${extended.join(', ')}: extended with AI, and the consent does not say that it covers this. Show the original instead, or ask the client and tick it there.`)
  }

  if (problems.length) throw new APIError(`This cannot be published yet. ${problems.join(' ')}`, 400, { problems }, true)
}

export const publishRules =
  (opts: { consent?: boolean; always?: boolean } = {}): CollectionBeforeChangeHook =>
  async ({ data, req, collection, originalDoc }) => {
    const live = originalDoc?.id && collection.versions?.drafts ? await readLive(req, collection.slug, originalDoc.id) : null
    // A contributor writes drafts. Anything already on the site is changed, or taken down, by an editor or the owner.
    if (roleOf(req) === 'contributor' && live && !savesDraft(req, data._status) && !req.context?.internal)
      throw new APIError('This is published. Contributors can save a draft of a change; an editor or the owner publishes or unpublishes it.', 403, undefined, true)
    if (opts.always || data._status === 'published') await checkPublishable(req, collection.fields, { ...(originalDoc ?? {}), ...data }, opts)
    return data
  }

/** Settings pages go live the moment they are saved, so every save is checked. */
export const globalPublishRules: GlobalBeforeChangeHook = async ({ data, req, global, originalDoc }) => {
  await checkPublishable(req, global.fields, { ...(originalDoc ?? {}), ...data })
  return data
}

/** Payload brings back an earlier version of a settings page without asking any of its rules, so they are asked first, here. */
export const globalRestoreRules: NonNullable<NonNullable<GlobalConfig['hooks']>['beforeOperation']>[number] = async ({ args, global, operation, req }) => {
  if (operation === 'restoreVersion') {
    const { version } = await req.payload.findGlobalVersionByID({ slug: global.slug as 'home', id: args.id, depth: 0, req, overrideAccess: true })
    await checkPublishable(req, global.fields, version as unknown as Record<string, unknown>)
  }
  return args
}
