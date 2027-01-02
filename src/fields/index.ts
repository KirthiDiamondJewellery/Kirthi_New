import type { Field, NumberFieldSingleValidation, RelationshipFieldSingleValidation, Tab, UploadField, UploadFieldSingleValidation, Where } from 'payload'
import { APIError } from 'payload'
import { relationship, upload } from 'payload/shared'
import { editorField, staffField } from '@/access'
import { orSay } from './kinds'
import { savesDraft } from '@/lib/draftSave'
import { idOf } from '@/lib/eachBox'
import { codedSlug, kindOf, LIST_RESERVED, madeFrom, reservedProblem, rootSlug, slugify, TYPED_MAX } from '@/lib/slug'

/** A box that staff neither fill in nor need to read. It is not on their screens either as a column, a filter, a box to change in several entries, or a difference between two versions. */
export const UNSEEN = { hidden: true, disableBulkEdit: true, disableListColumn: true, disableListFilter: true, components: { Diff: '@/components/admin/Nothing#Nothing' } }

/** The films of the library: those that were uploaded, and photographs whose film is on YouTube or Vimeo. */
export const FILMS: Where = { or: [{ mimeType: { contains: 'video/' } }, { filmLink: { exists: true } }] }
/** What a box is called says what it takes: one for a film offers only films, and one for a poster frame only photographs. A player shows nothing else. */
const kindIn = (name: string): Where | null => (/film$/i.test(name) ? FILMS : /poster$/i.test(name) ? { mimeType: { contains: 'image/' } } : null)
export const media = (name: string, label: string, description?: string, extra: Partial<Field> = {}): Field =>
  ({ name, label, type: 'upload', relationTo: 'media', admin: { description }, ...(kindIn(name) && { filterOptions: kindIn(name) }), ...extra }) as Field

/**
 * A picture, or an entry, that a section cannot do without. It is asked for like every other box that is required, but the
 * database may keep the place empty. Pages keep their earlier versions, and where a place may never be empty, nothing that
 * once stood in it could ever be deleted from the library.
 */
export const NEEDED = 'Needed: this cannot be published without it.'
export const neededMedia = (name: string, label: string): Field => media(name, label, NEEDED, { validate: ((v, options) => upload(v, { ...options, required: true })) as UploadFieldSingleValidation } as Partial<Field>)
export const neededEntry: RelationshipFieldSingleValidation = (v, options) => relationship(v, { ...options, required: true })
/** A box for a count, such as days. Half of one is a slip, and the database would take it. */
export const whole = (min: number, max = Infinity): NumberFieldSingleValidation => (v) =>
  v === null || v === undefined || (Number.isInteger(v) && Number(v) >= min && Number(v) <= max) || `Write a whole number${max < Infinity ? ` from ${min} to ${max}` : `, at least ${min}`}.`

export const gallery = (name: string, label: string, description?: string): Field => ({
  name, label, type: 'array', labels: { singular: 'Image or film', plural: 'Images and films' }, admin: { description, initCollapsed: true, components: { afterInput: ['@/components/admin/SeveralAtOnce#SeveralAtOnce'] } },
  fields: [neededMedia('item', 'Image or film'), { name: 'caption', type: 'text' }, { name: 'credit', type: 'text', admin: { description: 'Photographer or videographer.' } }],
})

/** The photographs of a piece from all sides. They are turned with a finger, so each is only one of many and has no words of its own. */
export const sides = (name: string, label: string): Field => ({
  name, label, type: 'array', labels: { singular: 'Photograph', plural: 'Photographs' },
  admin: { description: 'For a button “Turn the piece” in the gallery of this piece. Needed are 8 to 72 photographs of one size, taken all round it from one tripod, with the same step each time, in the order in which the piece turns. 24 or 36 are usual. The first is seen before the button is pressed.', initCollapsed: true, components: { afterInput: ['@/components/admin/SeveralAtOnce#SeveralAtOnce'] } },
  fields: [{ ...neededMedia('item', 'Photograph'), filterOptions: { mimeType: { contains: 'image/' } } } as Field],
})

const ROOT = ['pages', 'policies', 'boutiques'] as const

/**
 * The address of a document. It follows the title until the first publish, or until someone writes their own;
 * after that it changes only on purpose. It is given a short code when the title has no Latin letters (a
 * Malayalam name, say) and a number when the address is taken. Pages, policies and boutiques share the top
 * level of the site, so their addresses are checked against one another and against the addresses the site
 * itself uses.
 */
export const slug = (from = 'title', opts: { root?: boolean } = {}): Field[] => [
  {
    name: 'slug', label: 'Address', type: 'text', index: true, unique: true, required: true,
    admin: { position: 'sidebar', components: { Field: { path: '@/components/admin/AddressField#AddressField', clientProps: { root: Boolean(opts.root) } } } },
    hooks: {
      // A copy starts with an address of its own.
      beforeDuplicate: [() => ''],
      beforeValidate: [
        async ({ value, data, req, originalDoc, collection, context }) => {
          const kind = kindOf(collection?.slug)
          const tidy = opts.root ? rootSlug : slugify
          const fromTitle = (doc: Record<string, unknown> | undefined) => tidy(String(doc?.[from] ?? ''))
          const before = String(originalDoc?.slug ?? '')
          const title = fromTitle({ ...originalDoc, ...data }), titleBefore = fromTitle(originalDoc)
          const typed = tidy(String(value ?? ''), TYPED_MAX)
          const published = Boolean(originalDoc?.publishedSlug)
          // The screen sends back the address it was given. It is somebody's own only when it is not one the site made. Any
          // other was typed, also one that looks like a numbered title: “ring-3” for the third ring.
          const byHand = typed !== '' && (published || (typed === before ? !madeFrom(before, titleBefore, kind) : typed !== title && !madeFrom(typed, '', kind)))
          if (published && !typed) return before
          const kept = typed !== '' && typed === before && title === titleBefore
          const base = byHand || kept ? typed : title || (madeFrom(before, '', kind) ? before : codedSlug(kind))
          if (!req?.payload || !collection) return base

          // Asked only of a new address: a page that has had such an address for years can still be saved and taken down.
          const refusal = (candidate: string) =>
            candidate === before ? null
              : opts.root ? reservedProblem(candidate, collection.slug) : ['pieces', 'journal'].includes(collection.slug) && LIST_RESERVED.includes(candidate) ? `The address “${candidate}” is used by the site itself. Choose another.` : null
          const taken = async (candidate: string) => {
            for (const c of opts.root ? ROOT : [collection.slug as 'pieces']) {
              const by = (await req.payload.find({ collection: c, where: { and: [{ slug: { equals: candidate } }, ...(c === collection.slug && originalDoc?.id ? [{ id: { not_equals: originalDoc.id } }] : [])] }, limit: 1, depth: 0, trash: true, req, overrideAccess: true })).docs[0]
              if (by) return by.deletedAt ? `The address /${candidate} belongs to an entry in the trash. Choose another, or delete that entry for good.` : `The address /${candidate} is already in use. Choose another.`
            }
            return null
          }
          // The address in a draft may be another entry’s by now. The one that stands in the list is this entry’s own, and visitors know it.
          const inTheList = async () => String((await req.payload.findByID({ collection: collection.slug as 'pieces', id: originalDoc!.id, depth: 0, trash: true, overrideAccess: true, req })).slug || before)
          // Whatever goes into the trash keeps its address there, so that it can be brought back as it was.
          if (data?.deletedAt && before) return (await taken(before)) ? inTheList() : before
          const problem = refusal(base) ?? (await taken(base))
          if (!problem) return base
          // An earlier version is brought back for its words. If its address belongs to another entry by now, this one keeps the address it has.
          if (context.isRestoringVersion && before) return (await taken(before)) ? inTheList() : before
          // Someone wrote an address that cannot be used: say so, at the latest when it is published. One made from a title is numbered quietly.
          if (byHand && (typed !== before || data?._status === 'published')) throw new APIError(problem, 400, undefined, true)
          if (byHand && savesDraft(req, data?._status)) return base
          const stem = byHand ? base : title || base
          for (let n = 2; n < 200; n++) if (!refusal(`${stem}-${n}`) && !(await taken(`${stem}-${n}`))) return `${stem}-${n}`
          return codedSlug(stem)
        },
      ],
    },
  },
  // The address visitors last knew. A copy has none, and an earlier version may only know an older one.
  { name: 'publishedSlug', label: 'Address visitors last knew', type: 'text', admin: UNSEEN, hooks: { beforeDuplicate: [() => null], beforeValidate: [({ value, originalDoc, context }) => (context.isRestoringVersion ? (originalDoc?.publishedSlug ?? value) : value)] } },
]

export const seoTab: Tab = {
  name: 'seo', label: 'Search and sharing',
  description: 'How this page appears in Google and when shared. Leave empty to use sensible defaults.',
  fields: [
    { name: 'preview', type: 'ui', admin: { disableListColumn: true, components: { Field: '@/components/admin/SeoPreview#SeoPreview' } } },
    { name: 'title', type: 'text', maxLength: 70, admin: { description: 'The site adds the name of the house, so about 35 characters of your own can be read in full. Only the home page shows its title as it stands.' } },
    { name: 'description', type: 'textarea', maxLength: 200, admin: { description: 'One or two sentences, up to about 155 characters.' } },
    media('image', 'Sharing image', 'A real photograph, used as it is.'),
    { name: 'canonical', type: 'text', admin: { description: 'Only if this page duplicates another. Normally leave empty.' } },
    { name: 'noindex', type: 'checkbox', label: 'Hide this page from search engines' },
  ],
}

/** Which prepared text an entry was made of (src/lib/preparedTexts.ts). A copy is an entry of its own. */
export const prepared: Field = { name: 'prepared', type: 'text', hooks: { beforeDuplicate: [() => null] }, admin: UNSEEN }

/** Said beside every box that is kept but has no effect on a page yet. */
export const NOT_YET = 'Not shown on the site yet.'

/** The file of a certificate. A paper that was filed under another kind since keeps nobody from correcting the rest. */
export const certificateFile = (name: string, hooks?: UploadField['hooks']): Field => ({
  name, label: 'Certificate file', type: 'upload', relationTo: 'documents', hooks, filterOptions: { kind: { equals: 'Certificate' } },
  validate: ((value, options) => idOf(value) === idOf(options.previousValue) || orSay('This paper is not filed as a certificate. Change its kind under Documents first, or choose another.')(value, { ...options, overrideAccess: true })) as UploadFieldSingleValidation,
  admin: { description: 'Visitors can open it when “Visitors may open it” is ticked on the paper itself, under Documents. Without that tick nothing of it is shown.' },
})

export const sortOrder: Field = { name: 'sortOrder', type: 'number', admin: { position: 'sidebar', description: 'Lower numbers come first in the list. Those without a number follow, the newest first.' } }
/** The same for boutiques, people and techniques, which are entered once and then stay. */
export const place: Field = { name: 'sortOrder', type: 'number', admin: { description: 'Lower numbers come first. Those without a number follow, in the order they were entered.' } }
export const featured: Field[] = [
  { name: 'featured', type: 'checkbox', admin: { position: 'sidebar', description: 'For sections that show the featured ones.' } },
  sortOrder,
]

/** A copy is about somebody else. What one client has signed says nothing about another. */
const ANOTHER_CLIENT = { beforeDuplicate: [() => null] }

export const consent: Field = {
  name: 'consent', type: 'group', label: 'Consent to publish', access: { read: staffField },
  admin: { description: 'Nothing about a client is published without their written consent.' },
  fields: [
    { name: 'confirmed', type: 'checkbox', label: 'The client has agreed in writing to this being published', hooks: { beforeDuplicate: [() => false] } },
    // Whoever may name a paper in the order of a list learns from that order what it is called. Contributors do not see this one, as in the list of papers.
    { name: 'document', type: 'upload', relationTo: 'documents', label: 'Consent document', access: { read: editorField }, hooks: ANOTHER_CLIENT },
    { name: 'coversAi', type: 'checkbox', label: 'The paper also covers pictures extended with AI', hooks: { beforeDuplicate: [() => false] }, admin: { description: 'Needed only when this entry shows such a picture.' } },
    { type: 'row', fields: [
      { name: 'signedOn', type: 'date', hooks: ANOTHER_CLIENT, admin: { description: 'For your own records, as it stands on the paper.' } },
      {
        name: 'takenBackOn', type: 'date', access: { create: editorField, update: editorField },
        admin: { description: 'While a day stands here, this cannot be published.', condition: (_, s) => Boolean(s?.takenBackOn) },
        // An earlier version knows nothing of the day. Bringing one back must not bring back the consent.
        hooks: { ...ANOTHER_CLIENT, beforeValidate: [({ value, originalDoc, context }) => (context.isRestoringVersion ? (originalDoc?.consent?.takenBackOn ?? value) : value)] },
      },
    ] },
    { name: 'notes', type: 'textarea', hooks: ANOTHER_CLIENT },
    { name: 'taking', type: 'ui', admin: { disableListColumn: true, components: { Field: '@/components/admin/Consent#Consent' } } },
  ],
}

export const lastReviewed = (description: string): Field => ({ name: 'lastReviewed', type: 'date', admin: { position: 'sidebar', description } })
