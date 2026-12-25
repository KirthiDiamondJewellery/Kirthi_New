import type { CollectionConfig } from 'payload'
import { APIError } from 'payload'
import { fileOrStaff, isEditorOrOwner, isStaff, ownerField, papersFor, roleOf, staffField } from '@/access'
import { forgetCopies } from '@/hooks/pictureCopies'
import { DEFAULT_BANNED, scanDocument } from '@/lib/bannedVocabulary'
import { provenanceProblems } from '@/lib/mediaRules'
import { mediaUsage, paperUsage, type Usage } from '@/lib/mediaUsage'

/** What somebody reads who tries to delete a file that an entry still needs. */
const refuseWhileUsed = (used: Usage[]) => {
  if (used.length) throw new APIError(`This is in use and cannot be deleted. Remove it first from: ${used.slice(0, 8).map((u) => `${u.title} (${u.area})`).join(', ')}${used.length > 8 ? ` and ${used.length - 8} more` : ''}.`, 400, { used }, true)
}

const isAi = (_: unknown, s: { provenance?: string }) => s?.provenance === 'ai-extended'
const isOriginal = (_: unknown, s: { provenance?: string }) => s?.provenance === 'original'

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Image or film', plural: 'Media library' },
  admin: {
    useAsTitle: 'filename', group: 'Library', defaultColumns: ['filename', 'alt', 'provenance', 'readyToPublish', 'updatedAt'],
    description: 'Real photographs and film of Kirthi’s work, people and premises. An item can appear on the site once it has alt text and complete provenance.',
  },
  access: { read: fileOrStaff, create: isStaff, update: isStaff, delete: isEditorOrOwner },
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
    resizeOptions: { width: 2880, height: 2880, fit: 'inside', withoutEnlargement: true },
    formatOptions: { format: 'webp', options: { quality: 86 } },
    imageSizes: [
      // Only two small sizes are made at upload. Every width a page needs is made on first request, in AVIF or WebP
      // as the browser prefers, and kept. That keeps an upload to a second or two instead of half a minute.
      { name: 'thumb', width: 320, formatOptions: { format: 'webp', options: { quality: 70 } } },
      { name: 'blur', width: 24, formatOptions: { format: 'webp', options: { quality: 30 } } },
    ],
  },
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req, operation }) => {
        const merged = { ...(originalDoc ?? {}), ...data }
        const problems = provenanceProblems(merged)
        data.readyToPublish = problems.length === 0
        let banned = DEFAULT_BANNED
        try { const g = await req.payload.findGlobal({ slug: 'banned-vocabulary', req, overrideAccess: true }); const terms = (g.terms ?? []).map((t) => t.term).filter(Boolean); if (terms.length) banned = terms } catch { /* keep the defaults */ }
        const words = scanDocument({ alt: merged.alt, title: merged.title, caption: merged.caption, credit: merged.credit }, banned)
        if (words.length) throw new APIError(`The house does not use “${words[0].term}” (found in ${words[0].path}).`, 400, undefined, true)
        if (operation === 'update' && originalDoc?.readyToPublish && !data.readyToPublish) {
          const used = (await mediaUsage(req.payload, originalDoc.id)).filter((u) => u.published)
          if (used.length) throw new APIError(`This is shown on the site (${used.slice(0, 5).map((u) => u.title).join(', ')}), so it must stay complete. ${problems.join(' ')}`, 400, { used }, true)
        }
        if (operation === 'update' && roleOf(req) === 'contributor' && originalDoc?.readyToPublish) {
          const used = (await mediaUsage(req.payload, originalDoc.id)).filter((u) => u.published)
          if (used.length) throw new APIError('This is shown on the site. An editor or the owner changes it.', 403, undefined, true)
        }
        return data
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const derived = await req.payload.count({ collection: 'media', where: { sourceOriginal: { equals: id } }, req, overrideAccess: true })
        if (derived.totalDocs > 0) throw new APIError('This original has items made from it. Delete those first, or keep the original.', 400, undefined, true)
        refuseWhileUsed(await mediaUsage(req.payload, id))
      },
    ],
    afterDelete: [forgetCopies],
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
    { type: 'row', admin: { condition: isAi }, fields: [{ name: 'aiTool', label: 'Tool used', type: 'text' }, { name: 'aiNote', label: 'What was done', type: 'textarea', access: { read: staffField } }] },
    { type: 'row', admin: { condition: isAi }, fields: [
      { name: 'approvedBy', label: 'Approved by (owner)', type: 'text', access: { create: ownerField, update: ownerField } },
      { name: 'approvedOn', label: 'Approved on', type: 'date', access: { create: ownerField, update: ownerField } },
    ] },
    { name: 'readyToPublish', label: 'Ready to appear on the site', type: 'checkbox', admin: { readOnly: true, position: 'sidebar' } },
    { name: 'poster', label: 'Poster frame (film only)', type: 'upload', relationTo: 'media', admin: { description: 'A real frame from the film.', condition: (d) => String(d?.mimeType ?? '').startsWith('video/') } },
    { name: 'captions', label: 'Captions file text (film only)', type: 'textarea', admin: { condition: (d) => String(d?.mimeType ?? '').startsWith('video/') } },
    { type: 'collapsible', label: 'Details', admin: { initCollapsed: true }, fields: [
      { name: 'title', type: 'text' }, { name: 'caption', type: 'text' }, { name: 'credit', type: 'text' },
      { type: 'row', fields: [{ name: 'location', type: 'text' }, { name: 'peopleShown', type: 'text', access: { read: staffField } }] },
      { name: 'piecesShown', type: 'relationship', relationTo: 'pieces', hasMany: true },
      { name: 'album', type: 'text', index: true, admin: { description: 'A folder name, to keep a large library tidy.' } },
      { name: 'tags', type: 'text', hasMany: true },
      { type: 'row', fields: [{ name: 'usageRights', type: 'text', access: { read: staffField } }, { name: 'rightsExpire', type: 'date', access: { read: staffField } }] },
    ] },
  ],
}

/** Certificates, consent forms and other files. Never public. */
export const Documents: CollectionConfig = {
  slug: 'documents',
  labels: { singular: 'Document', plural: 'Documents' },
  admin: { useAsTitle: 'filename', group: 'Library', defaultColumns: ['filename', 'title', 'kind', 'createdAt'], description: 'Consent forms and certificate files. Visitors never see them. Contributors see and add certificates only.' },
  access: { read: papersFor, create: isStaff, update: papersFor, delete: isEditorOrOwner },
  hooks: {
    beforeValidate: [({ data, req }) => {
      if (roleOf(req) === 'contributor' && data?.kind !== 'Certificate') throw new APIError('Contributors can add certificates: choose “Certificate” as the kind. Consent forms are added by an editor or the owner.', 403, undefined, true)
      return data
    }],
    // A story stays on the site only as long as the house can show the signed consent for it.
    beforeDelete: [async ({ id, req }) => refuseWhileUsed(await paperUsage(req.payload, id))],
  },
  upload: {
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    // Nothing on the way to the reader, and no browser on a shared computer, may keep a copy.
    modifyResponseHeaders: ({ headers }) => { headers.set('Cache-Control', 'private, no-store'); return headers },
  },
  fields: [{ name: 'title', type: 'text' }, { name: 'kind', type: 'select', options: ['Consent', 'Certificate', 'Other'], admin: { description: 'Say what it is. A consent form stays between the owner and the editors.' } }],
}
