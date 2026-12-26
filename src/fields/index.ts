import type { Field, Tab } from 'payload'
import { APIError } from 'payload'
import { editorField, staffField } from '@/access'
import { codedSlug, LIST_RESERVED, madeFrom, reservedProblem, rootSlug, slugify, TYPED_MAX } from '@/lib/slug'

/** What a box is called says what it takes: one for a film offers only films, and one for a poster frame only photographs. A player shows nothing else. */
const kindIn = (name: string) => (/film$/i.test(name) ? 'video/' : /poster$/i.test(name) ? 'image/' : null)
export const media = (name: string, label: string, description?: string, extra: Partial<Field> = {}): Field =>
  ({ name, label, type: 'upload', relationTo: 'media', admin: { description }, ...(kindIn(name) && { filterOptions: { mimeType: { contains: kindIn(name) } } }), ...extra }) as Field

export const gallery = (name: string, label: string, description?: string): Field => ({
  name, label, type: 'array', labels: { singular: 'Image or film', plural: 'Images and films' }, admin: { description, initCollapsed: true },
  fields: [media('item', 'Image or film', undefined, { required: true }), { name: 'caption', type: 'text' }, { name: 'credit', type: 'text', admin: { description: 'Photographer or videographer.' } }],
})

const ROOT = ['pages', 'policies', 'boutiques'] as const
/** What an entry is called in the address the site makes for it, where that is not the name of its list. */
const KIND: Record<string, string> = { 'bridal-stories': 'story', 'case-studies': 'commission', policies: 'policy' }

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
        async ({ value, data, req, originalDoc, collection }) => {
          const kind = KIND[collection?.slug ?? ''] ?? (collection?.slug ?? 'item').replace(/s$/, '')
          const tidy = opts.root ? rootSlug : slugify
          const fromTitle = (doc: Record<string, unknown> | undefined) => tidy(String(doc?.[from] ?? ''))
          const before = String(originalDoc?.slug ?? '')
          const title = fromTitle({ ...originalDoc, ...data })
          const typed = tidy(String(value ?? ''), TYPED_MAX)
          const published = Boolean(originalDoc?.publishedSlug)
          // The screen sends back the address it was given. It is somebody's own only when it is not one the site made.
          const byHand = typed !== '' && (typed === before ? published || !madeFrom(before, fromTitle(originalDoc), kind) : !(title && madeFrom(typed, title, kind)))
          if (published && !typed) return before
          const base = byHand ? typed : title || (madeFrom(before, '', kind) ? before : codedSlug(kind))
          if (!req?.payload || !collection) return base

          // Asked only of a new address: a page that has had such an address for years can still be saved and taken down.
          const refusal = (candidate: string) =>
            candidate === before ? null
              : opts.root ? reservedProblem(candidate, collection.slug) : ['pieces', 'journal'].includes(collection.slug) && LIST_RESERVED.includes(candidate) ? `The address “${candidate}” is used by the site itself. Choose another.` : null
          const taken = async (candidate: string) => {
            for (const c of opts.root ? ROOT : [collection.slug as 'pieces'])
              if ((await req.payload.count({ collection: c, where: { and: [{ slug: { equals: candidate } }, ...(c === collection.slug && originalDoc?.id ? [{ id: { not_equals: originalDoc.id } }] : [])] }, req, overrideAccess: true })).totalDocs > 0) return true
            return false
          }
          const problem = refusal(base)
          if (!problem && !(await taken(base))) return base
          // Someone wrote an address that cannot be used: say so. One made from a title is numbered quietly.
          if (byHand && typed !== before) throw new APIError(problem ?? `The address /${base} is already in use. Choose another.`, 400, undefined, true)
          for (let n = 2; n < 200; n++) if (!refusal(`${base}-${n}`) && !(await taken(`${base}-${n}`))) return `${base}-${n}`
          return codedSlug(base)
        },
      ],
    },
  },
  // The address visitors last knew. A copy has none, and an earlier version may only know an older one.
  { name: 'publishedSlug', type: 'text', admin: { hidden: true }, hooks: { beforeDuplicate: [() => null], beforeValidate: [({ value, originalDoc, context }) => (context.isRestoringVersion ? (originalDoc?.publishedSlug ?? value) : value)] } },
]

export const seoTab: Tab = {
  name: 'seo', label: 'Search and sharing',
  description: 'How this page appears in Google and when shared. Leave empty to use sensible defaults.',
  fields: [
    { name: 'preview', type: 'ui', admin: { components: { Field: '@/components/admin/SeoPreview#SeoPreview' } } },
    { name: 'title', type: 'text', maxLength: 70, admin: { description: 'Up to about 60 characters.' } },
    { name: 'description', type: 'textarea', maxLength: 200, admin: { description: 'One or two sentences, up to about 155 characters.' } },
    media('image', 'Sharing image', 'A real photograph, used as it is.'),
    { name: 'canonical', type: 'text', admin: { description: 'Only if this page duplicates another. Normally leave empty.' } },
    { name: 'noindex', type: 'checkbox', label: 'Hide this page from search engines' },
  ],
}

/** Said beside every box that is kept but has no effect on a page yet. */
export const NOT_YET = 'Not shown on the site yet.'

export const sortOrder: Field = { name: 'sortOrder', type: 'number', admin: { position: 'sidebar', description: 'Lower numbers come first in the list. Those without a number follow, the newest first.' } }
/** The same for people and techniques, which are entered once and then stay. */
export const place: Field = { name: 'sortOrder', type: 'number', admin: { description: 'Lower numbers come first. Those without a number follow, in the order they were entered.' } }
export const featured: Field[] = [
  { name: 'featured', type: 'checkbox', admin: { position: 'sidebar', description: 'For sections that show the featured ones.' } },
  sortOrder,
]

export const consent: Field = {
  name: 'consent', type: 'group', label: 'Consent to publish', access: { read: staffField },
  admin: { description: 'Nothing about a client is published without their written consent.' },
  fields: [
    { name: 'confirmed', type: 'checkbox', label: 'The client has agreed in writing to this being published' },
    { name: 'document', type: 'upload', relationTo: 'documents', label: 'Consent document' },
    { name: 'coversAi', type: 'checkbox', label: 'The paper also covers pictures extended with AI', admin: { description: 'Needed only when this entry shows such a picture.' } },
    { type: 'row', fields: [
      { name: 'signedOn', type: 'date', admin: { description: 'For your own records, as it stands on the paper.' } },
      {
        name: 'takenBackOn', type: 'date', access: { create: editorField, update: editorField },
        admin: { description: 'While a day stands here, this cannot be published.', condition: (_, s) => Boolean(s?.takenBackOn) },
        // An earlier version knows nothing of the day. Bringing one back must not bring back the consent.
        hooks: { beforeValidate: [({ value, originalDoc, context }) => (context.isRestoringVersion ? (originalDoc?.consent?.takenBackOn ?? value) : value)] },
      },
    ] },
    { name: 'notes', type: 'textarea' },
    { name: 'taking', type: 'ui', admin: { components: { Field: '@/components/admin/Consent#Consent' } } },
  ],
}

export const lastReviewed: Field = { name: 'lastReviewed', type: 'date', admin: { position: 'sidebar', description: 'Shown on policies. Update it whenever the wording is checked.' } }
