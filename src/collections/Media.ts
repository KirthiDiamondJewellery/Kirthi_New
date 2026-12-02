import type { CollectionConfig } from 'payload'
import { APIError } from 'payload'
import { anyone, isEditorOrOwner, isStaff, ownerField } from '@/access'
import { provenanceProblems } from '@/lib/mediaRules'
import { mediaUsage } from '@/lib/mediaUsage'

const isAi = (_: unknown, s: { provenance?: string }) => s?.provenance === 'ai-extended'
const isOriginal = (_: unknown, s: { provenance?: string }) => s?.provenance === 'original'

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Image or film', plural: 'Media library' },
  admin: {
    useAsTitle: 'filename', group: 'Library', defaultColumns: ['filename', 'alt', 'provenance', 'readyToPublish', 'updatedAt'],
    description: 'Real photographs and film of Kirthi’s work, people and premises. An item can appear on the site once it has alt text and complete provenance.',
  },
  access: { read: anyone, create: isStaff, update: isStaff, delete: isEditorOrOwner },
  endpoints: [
    {
      // Where an item appears, for the media library's usage view.
      path: '/:id/usage', method: 'get',
      handler: async (req) => {
        if (!req.user) return Response.json({ error: 'Sign in first.' }, { status: 401 })
        return Response.json({ used: await mediaUsage(req.payload, String(req.routeParams?.id)) })
      },
    },
  ],
  upload: {
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/tiff', 'video/mp4', 'video/quicktime', 'video/webm'],
    focalPoint: true,
    adminThumbnail: 'thumb',
    formatOptions: { format: 'webp', options: { quality: 86 } },
    imageSizes: [
      { name: 'thumb', width: 320, formatOptions: { format: 'webp', options: { quality: 70 } } },
      ...[480, 768, 1200, 1920].flatMap((width) => [
        { name: `w${width}`, width, withoutEnlargement: true, formatOptions: { format: 'webp' as const, options: { quality: 78 } } },
        { name: `w${width}avif`, width, withoutEnlargement: true, formatOptions: { format: 'avif' as const, options: { quality: 55 } } },
      ]),
      { name: 'blur', width: 24, formatOptions: { format: 'webp', options: { quality: 30 } } },
    ],
  },
  hooks: {
    beforeChange: [
      ({ data, originalDoc }) => {
        const merged = { ...(originalDoc ?? {}), ...data }
        data.readyToPublish = provenanceProblems(merged).length === 0
        return data
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const derived = await req.payload.count({ collection: 'media', where: { sourceOriginal: { equals: id } }, req, overrideAccess: true })
        if (derived.totalDocs > 0) throw new APIError('This original has items made from it. Delete those first, or keep the original.', 400, undefined, true)
        const used = await mediaUsage(req.payload, id)
        if (used.length) throw new APIError(`This is in use and cannot be deleted. Remove it first from: ${used.slice(0, 8).map((u) => `${u.title} (${u.area})`).join(', ')}${used.length > 8 ? ` and ${used.length - 8} more` : ''}.`, 400, { used }, true)
      },
    ],
  },
  fields: [
    { name: 'alt', label: 'Alt text', type: 'text', admin: { description: 'Say what the picture shows, for someone who cannot see it. Required before it can appear on the site.' } },
    {
      name: 'provenance', type: 'radio', admin: { description: 'Where this came from. There is no option for material made from nothing: it is never used.' },
      options: [{ label: 'Original: a real photograph or film', value: 'original' }, { label: 'AI-extended from an original', value: 'ai-extended' }],
    },
    { type: 'row', admin: { condition: isOriginal }, fields: [
      { name: 'source', label: 'Photographer or source', type: 'text' },
      { name: 'takenOn', label: 'Date made', type: 'date' },
    ] },
    { name: 'sourceOriginal', label: 'The original it was made from', type: 'upload', relationTo: 'media', admin: { condition: isAi }, filterOptions: { provenance: { equals: 'original' } } },
    { type: 'row', admin: { condition: isAi }, fields: [{ name: 'aiTool', label: 'Tool used', type: 'text' }, { name: 'aiNote', label: 'What was done', type: 'textarea' }] },
    { type: 'row', admin: { condition: isAi }, fields: [
      { name: 'approvedBy', label: 'Approved by (owner)', type: 'text', access: { create: ownerField, update: ownerField } },
      { name: 'approvedOn', label: 'Approved on', type: 'date', access: { create: ownerField, update: ownerField } },
    ] },
    { name: 'readyToPublish', label: 'Ready to appear on the site', type: 'checkbox', admin: { readOnly: true, position: 'sidebar' } },
    { name: 'poster', label: 'Poster frame (film only)', type: 'upload', relationTo: 'media', admin: { description: 'A real frame from the film.', condition: (d) => String(d?.mimeType ?? '').startsWith('video/') } },
    { name: 'captions', label: 'Captions file text (film only)', type: 'textarea', admin: { condition: (d) => String(d?.mimeType ?? '').startsWith('video/') } },
    { type: 'collapsible', label: 'Details', admin: { initCollapsed: true }, fields: [
      { name: 'title', type: 'text' }, { name: 'caption', type: 'text' }, { name: 'credit', type: 'text' },
      { type: 'row', fields: [{ name: 'location', type: 'text' }, { name: 'peopleShown', type: 'text' }] },
      { name: 'piecesShown', type: 'relationship', relationTo: 'pieces', hasMany: true },
      { name: 'album', type: 'text', index: true, admin: { description: 'A folder name, to keep a large library tidy.' } },
      { name: 'tags', type: 'text', hasMany: true },
      { type: 'row', fields: [{ name: 'usageRights', type: 'text' }, { name: 'rightsExpire', type: 'date' }] },
    ] },
  ],
}

/** Certificates, consent forms and other files. Never public: staff only. */
export const Documents: CollectionConfig = {
  slug: 'documents',
  labels: { singular: 'Document', plural: 'Documents' },
  admin: { useAsTitle: 'filename', group: 'Library', description: 'Consent forms and certificate files. Not visible to the public unless placed on a page.' },
  access: { read: isStaff, create: isStaff, update: isStaff, delete: isEditorOrOwner },
  upload: { mimeTypes: ['application/pdf', 'image/jpeg', 'image/png'] },
  fields: [{ name: 'title', type: 'text' }, { name: 'kind', type: 'select', options: ['Consent', 'Certificate', 'Other'] }],
}
