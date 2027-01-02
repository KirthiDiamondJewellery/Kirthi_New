import type { CollectionBeforeChangeHook, CollectionBeforeOperationHook, Field, GlobalBeforeChangeHook, GlobalConfig, PayloadRequest } from 'payload'
import { APIError } from 'payload'
import { roleOf } from '@/access'
import { addressesNow, entryAt, filesAmong, redirectsNow } from '@/lib/addresses'
import { DEFAULT_WORDS, scanDocument, UNLAWFUL } from '@/lib/bannedVocabulary'
import { collectUploads } from '@/lib/collectUploads'
import { newestOf, savesDraft } from '@/lib/draftSave'
import { idOf } from '@/lib/eachBox'
import { gapsIn } from '@/lib/gaps'
import { dayInWords } from '@/lib/india'
import { entriesIn, isAddress, leadsTo, linksIn, pathOnly, tidyLink } from '@/lib/links'
import { readLive } from '@/lib/live'
import { type MediaLike, originalProblems, provenanceProblems, soundProblems } from '@/lib/mediaRules'
import { placeOf } from '@/lib/placeOf'
import { isFile } from '@/lib/redirects'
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

/** Each of these words that was found, with every place it stands in. */
function placesOf(fields: Field[], data: Record<string, unknown>, words: string[]): { term: string; at: string }[] {
  const places = new Map<string, Set<string>>()
  for (const hit of scanDocument(data, words)) places.set(hit.term, (places.get(hit.term) ?? new Set()).add(placeOf(fields, data, hit.path)))
  return [...places].map(([term, at]) => ({ term, at: [...at].join('; ') }))
}
/** One sentence for each word found: the word, every place it stands in, and what to write instead. Nothing is changed by itself. */
export async function wordProblems(req: PayloadRequest, fields: Field[], data: Record<string, unknown>): Promise<string[]> {
  const words = await wordsNotUsed(req)
  return placesOf(fields, data, words.map((w) => w.term)).map(({ term, at }) => {
    const instead = words.find((w) => w.term.trim().toLowerCase() === term)?.useInstead?.trim()
    return `The house does not use “${term}”. It stands in: ${at}.${instead ? ` Write instead: ${instead}.` : ''}`
  })
}

/**
 * Links in the text and buttons that would lead nobody anywhere. A page that is still a draft counts as there: the articles
 * of the house point at one another, and one of them has to be first. Until such a page is published its link is left out.
 */
async function linkProblems(req: PayloadRequest, fields: Field[], data: Record<string, unknown>): Promise<string[]> {
  const typed = linksIn(data).map(({ link, path }) => ({ to: tidyLink(link), path })), none = new Map<string, Set<string>>(), wrong = new Map<string, Set<string>>(), lost = new Set<string>()
  const note = (list: Map<string, Set<string>>, to: string, path: string) => list.set(to, (list.get(to) ?? new Set()).add(placeOf(fields, data, path)))
  if (typed.length) {
    const ways = { live: await addressesNow(req.payload, req), rules: await redirectsNow(req.payload, req), files: await filesAmong(req.payload, typed.map(({ to }) => pathOnly(to)), req) }
    for (const { to, path } of typed) {
      if (!isAddress(to)) note(wrong, to, path)
      else if (!leadsTo(to, ways) && !(await entryAt(req.payload, pathOnly(to), req))) note(none, to, path)
    }
  }
  // A link can be given an entry instead of an address. It follows that entry wherever it goes, but not into the trash.
  for (const { path, doc } of entriesIn(data)) {
    const id = idOf(doc.value), there = id !== null && (await req.payload.count({ collection: doc.relationTo as 'pages', where: { id: { equals: id } }, overrideAccess: true, req })).totalDocs
    if (!there) lost.add(placeOf(fields, data, path))
  }
  return [
    ...[...wrong].map(([to, at]) => `“${to}” is no address, and a link has it: ${[...at].join('; ')}. Write /bespoke for a page of this site, or the full address of another website, starting with https://.`),
    ...[...none].map(([to, at]) => `There is no ${isFile(pathOnly(to)) ? 'file' : 'page'} at ${pathOnly(to)}, where a link leads: ${[...at].join('; ')}. ${isFile(pathOnly(to)) ? 'Lead to a page of this site instead' : 'Make that page first (a draft is enough)'}, or take the link out.`),
    ...(lost.size ? [`A link leads to an entry that has been deleted: ${[...lost].join('; ')}. Choose another entry for it, or take the link out.`] : []),
  ]
}

/** `fair`: where the house says what holds for a purchase. An article may write about what the rules do not allow. `more`: what else this kind of entry needs. */
type Asked = { consent?: boolean; restored?: boolean; fair?: boolean; more?: (req: PayloadRequest, data: Record<string, unknown>) => Promise<string[]> }
/** Runs every rule that guards publishing. Throws one message that lists everything to fix, in plain words. */
export async function checkPublishable(req: PayloadRequest, fields: Field[], data: Record<string, unknown>, opts: Asked = {}) {
  const problems: string[] = []
  if (roleOf(req) === 'contributor') problems.push('Contributors can save drafts. Ask an editor or the owner to publish.')

  problems.push(...(await wordProblems(req, fields, data)))
  const unfair = opts.fair ? placesOf(fields, data, UNLAWFUL) : []
  if (unfair.length) problems.push(`${unfair.map(({ term, at }) => `“${term}” stands in: ${at}.`).join(' ')} The rules on fair trade do not allow this sentence. Write what does apply.`)
  if (opts.more) problems.push(...(await opts.more(req, data)))

  const gaps = [...new Set(gapsIn(data).map((g) => `${g.gap} (${placeOf(fields, data, g.path)})`))]
  if (gaps.length) problems.push(`There is still a gap in square brackets: ${gaps.join('; ')}. Fill it in, or take the brackets away.`)

  // An earlier version cannot be changed before it is brought back, and a link that leads nowhere is left out by itself.
  if (!opts.restored) problems.push(...(await linkProblems(req, fields, data)))

  const ids = collectUploads(fields, data), extended: string[] = []
  if (ids.length) {
    // The pictures themselves, the poster frame of each film, and the original of each picture that was extended.
    const read = async (wanted: unknown[]) => (await req.payload.find({ collection: 'media', where: { id: { in: [...new Set(wanted.filter(Boolean))] } }, limit: 0, pagination: false, depth: 0, req, overrideAccess: true })).docs as MediaLike[]
    const items = await read(ids), next = await read(items.flatMap((m) => [m.poster, m.sourceOriginal])), beneath = [...next, ...(await read(next.map((m) => m.sourceOriginal)))]
    const name = (m: MediaLike) => `“${m.filename ?? m.id}”`
    for (const m of items) {
      if (m.provenance === 'ai-extended') extended.push(name(m))
      // A film that is ready already was there before anybody asked for its words.
      const issues = [...provenanceProblems(m), ...(m.readyToPublish ? [] : soundProblems(m))]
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

/** Several entries are changed at once from their list. Whether more than their state is changed can be told only here, from what was sent. */
export const noteSeveral: CollectionBeforeOperationHook = ({ args, collection, context, operation }) => {
  const { id, data } = args as { id?: number | string; data?: Record<string, unknown> }
  if (operation === 'update') context.several = id ? null : { collection: collection.slug, more: Object.keys(data ?? {}).some((k) => k !== '_status' && k !== 'deletedAt') }
  return args
}

export const publishRules =
  (opts: Asked & { always?: boolean } = {}): CollectionBeforeChangeHook =>
  async ({ data, req, collection, originalDoc, context }) => {
    if (originalDoc?.deletedAt && roleOf(req) === 'contributor') throw new APIError('This is in the trash. An editor or the owner can bring it back.', 403, undefined, true)
    const live = originalDoc?.id && collection.versions?.drafts ? await readLive(req, collection.slug, originalDoc.id) : null
    // Anything goes into the trash, whatever the rules would say about its words by now.
    if (data.deletedAt) return data
    const aside = savesDraft(req, data._status)
    // A contributor writes drafts. Anything already on the site is changed, or taken down, by an editor or the owner.
    if (roleOf(req) === 'contributor' && live && !aside)
      throw new APIError('This is published. Contributors can save a draft of a change; an editor or the owner publishes or unpublishes it.', 403, undefined, true)
    // From the list nobody sees what else would go on the site. One field for many would publish a colleague's half-written
    // change with it, or a page that nobody has published yet; taking many down would put the old text on top of a change.
    const several = context.several as { collection: string; more: boolean } | null | undefined, many = several?.collection === collection.slug, publishes = data._status === 'published'
    if (many && live && !aside && (several.more || !publishes) && (await newestOf(req, collection.slug, live.id))?._status === 'draft')
      throw new APIError(`This has a change that is not published yet. ${publishes ? 'Publish that change on its own page first.' : 'Take it down on its own page: the change is kept there.'}`, 400, undefined, true)
    if (many && !live && publishes && several.more && collection.versions?.drafts) throw new APIError('This is not on the site yet. Choose “Save Draft” to change it here, and publish it afterwards.', 400, undefined, true)
    // “Revert to published” gives up a draft and leaves the site as it is. What stands there may break a rule by now, such as a word
    // that is no longer used, but nobody could see or mend that in the draft that is before them.
    if (context.reverts) return data
    if (opts.always || publishes) await checkPublishable(req, collection.fields, { ...(originalDoc ?? {}), ...data }, opts)
    return data
  }

/** Settings pages go live the moment they are saved, so every save is checked. */
export const globalPublishRules: GlobalBeforeChangeHook = async ({ data, req, global, originalDoc }) => {
  await checkPublishable(req, global.fields, { ...(originalDoc ?? {}), ...data }, { fair: true })
  return data
}

/** Payload brings back an earlier version of a settings page without asking any of its rules, so they are asked first, here. */
export const globalRestoreRules: NonNullable<NonNullable<GlobalConfig['hooks']>['beforeOperation']>[number] = async ({ args, global, operation, req }) => {
  if (operation === 'restoreVersion') {
    const { version } = await req.payload.findGlobalVersionByID({ slug: global.slug as 'home', id: args.id, depth: 0, req, overrideAccess: true })
    await checkPublishable(req, global.fields, version as unknown as Record<string, unknown>, { restored: true, fair: true })
  }
  return args
}
