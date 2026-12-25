import type { Field, Tab } from 'payload'
import { APIError } from 'payload'
import { staffField } from '@/access'
import { LIST_RESERVED, reservedProblem, rootSlug, slugify } from '@/lib/slug'

export const media = (name: string, label: string, description?: string, extra: Partial<Field> = {}): Field =>
  ({ name, label, type: 'upload', relationTo: 'media', admin: { description }, ...extra }) as Field

export const gallery = (name: string, label: string, description?: string): Field => ({
  name, label, type: 'array', labels: { singular: 'Image or film', plural: 'Images and films' }, admin: { description, initCollapsed: true },
  fields: [media('item', 'Image or film', undefined, { required: true }), { name: 'caption', type: 'text' }, { name: 'credit', type: 'text', admin: { description: 'Photographer or videographer.' } }],
})

const ROOT = ['pages', 'policies', 'boutiques'] as const
/** What an entry is called in the address the site makes for it, where that is not the name of its list. */
const KIND: Record<string, string> = { 'bridal-stories': 'story', 'case-studies': 'commission', policies: 'policy' }

/**
 * The address of a document. Made from its title when left empty; given a short code when the title has no
 * Latin letters (a Malayalam name, say); numbered when the address is taken. Pages, policies and boutiques
 * share the top level of the site, so their addresses are checked against one another and against the
 * addresses the site itself uses.
 */
export const slug = (from = 'title', opts: { root?: boolean } = {}): Field[] => [
  {
    name: 'slug', type: 'text', index: true, unique: true, required: true,
    admin: { position: 'sidebar', description: opts.root ? 'The page address, for example heritage or pages/policies. Made from the title if left empty. If you change it after publishing, the old address redirects to the new one.' : 'The last part of the page address. Made from the title if left empty. For a title in Malayalam, type a short one in Latin letters. If you change it after publishing, the old address redirects to the new one.' },
    hooks: {
      beforeValidate: [
        async ({ value, data, req, originalDoc, collection }) => {
          const typed = String(value || '')
          const tidy = opts.root ? rootSlug : (s: string) => slugify(s)
          const base = tidy(typed) || tidy(String(data?.[from] || '')) || `${KIND[collection?.slug ?? ''] ?? (collection?.slug ?? 'item').replace(/s$/, '')}-${Date.now().toString(36)}`
          if (!req?.payload || !collection) return base
          // Asked only of a new address: a page that has had such an address for years can still be saved and taken down.
          if (opts.root && base !== originalDoc?.slug) { const problem = reservedProblem(base); if (problem) throw new APIError(problem, 400, undefined, true) }
          if (!opts.root && ['pieces', 'journal'].includes(collection.slug) && LIST_RESERVED.includes(base)) throw new APIError(`The address “${base}” is used by the site itself. Choose another.`, 400, undefined, true)
          const taken = async (candidate: string) => {
            for (const c of opts.root ? ROOT : [collection.slug as 'pieces'])
              if ((await req.payload.count({ collection: c, where: { and: [{ slug: { equals: candidate } }, ...(c === collection.slug && originalDoc?.id ? [{ id: { not_equals: originalDoc.id } }] : [])] }, req, overrideAccess: true })).totalDocs > 0) return true
            return false
          }
          if (!(await taken(base))) return base
          // Someone typed an address that is taken: say so. One made from a title is numbered quietly.
          if (typed && tidy(typed) === base && originalDoc?.slug !== base) throw new APIError(`The address /${base} is already in use. Choose another.`, 400, undefined, true)
          for (let n = 2; n < 200; n++) if (!(await taken(`${base}-${n}`))) return `${base}-${n}`
          return `${base}-${Date.now().toString(36)}`
        },
      ],
    },
  },
  { name: 'publishedSlug', type: 'text', admin: { hidden: true } },
]

export const seoTab: Tab = {
  name: 'seo', label: 'Search and sharing',
  description: 'How this page appears in Google and when shared. Leave empty to use sensible defaults.',
  fields: [
    { name: 'preview', type: 'ui', admin: { components: { Field: '@/components/admin/SeoPreview#SeoPreview' } } },
    { name: 'title', type: 'text', maxLength: 70, admin: { description: 'Up to about 60 characters.' } },
    { name: 'description', type: 'textarea', maxLength: 200, admin: { description: 'One or two sentences, up to about 155 characters.' } },
    media('image', 'Sharing image', 'A real photograph. The wordmark is added automatically.'),
    { name: 'canonical', type: 'text', admin: { description: 'Only if this page duplicates another. Normally leave empty.' } },
    { name: 'noindex', type: 'checkbox', label: 'Hide this page from search engines' },
  ],
}

export const featured: Field[] = [
  { name: 'featured', type: 'checkbox', admin: { position: 'sidebar' } },
  { name: 'sortOrder', type: 'number', admin: { position: 'sidebar', description: 'Lower numbers come first.' } },
]

export const consent: Field = {
  name: 'consent', type: 'group', label: 'Consent to publish', access: { read: staffField },
  admin: { description: 'Nothing about a client is published without their written consent.' },
  fields: [
    { name: 'confirmed', type: 'checkbox', label: 'The client has agreed in writing to this being published' },
    { name: 'document', type: 'upload', relationTo: 'documents', label: 'Consent document' },
    { name: 'notes', type: 'textarea' },
  ],
}

export const lastReviewed: Field = { name: 'lastReviewed', type: 'date', admin: { position: 'sidebar', description: 'Shown publicly. Update it whenever the wording is checked.' } }

/**
 * Days are typed and shown as 15/08/2026 everywhere in the admin. Left to itself it puts the month first, and
 * 04/05/2026 is kept as the fifth of April. Dates with a time of day spell the month out and stay as they are.
 */
export const dayFirst = (fields: Field[]): Field[] => fields.map((f): Field => {
  if (f.type === 'date') return f.admin?.date ? f : { ...f, admin: { ...f.admin, date: { displayFormat: 'dd/MM/yyyy' } } }
  if (f.type === 'tabs') return { ...f, tabs: f.tabs.map((t) => ({ ...t, fields: dayFirst(t.fields) })) }
  return 'fields' in f ? ({ ...f, fields: dayFirst(f.fields) } as Field) : f
})
