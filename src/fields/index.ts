import type { Field, Tab } from 'payload'
import { slugify } from '@/lib/slug'

export const media = (name: string, label: string, description?: string, extra: Partial<Field> = {}): Field =>
  ({ name, label, type: 'upload', relationTo: 'media', admin: { description }, ...extra }) as Field

export const gallery = (name: string, label: string, description?: string): Field => ({
  name, label, type: 'array', labels: { singular: 'Image or film', plural: 'Images and films' }, admin: { description, initCollapsed: true },
  fields: [media('item', 'Image or film', undefined, { required: true }), { name: 'caption', type: 'text' }, { name: 'credit', type: 'text', admin: { description: 'Photographer or videographer.' } }],
})

export const slug = (from = 'title'): Field[] => [
  {
    name: 'slug', type: 'text', index: true, unique: true, required: true,
    admin: { position: 'sidebar', description: 'The last part of the page address. Made from the title if left empty. If you change it after publishing, the old address redirects to the new one.' },
    hooks: { beforeValidate: [({ value, data }) => slugify(String(value || data?.[from] || ''))] },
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
  name: 'consent', type: 'group', label: 'Consent to publish',
  admin: { description: 'Nothing about a client is published without their written consent.' },
  fields: [
    { name: 'confirmed', type: 'checkbox', label: 'The client has agreed in writing to this being published' },
    { name: 'document', type: 'upload', relationTo: 'documents', label: 'Consent document' },
    { name: 'notes', type: 'textarea' },
  ],
}

export const lastReviewed: Field = { name: 'lastReviewed', type: 'date', admin: { position: 'sidebar', description: 'Shown publicly. Update it whenever the wording is checked.' } }
