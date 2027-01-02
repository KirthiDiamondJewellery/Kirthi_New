import type { CollectionAfterChangeHook, CollectionBeforeChangeHook, CollectionConfig, UploadFieldSingleValidation } from 'payload'
import { APIError } from 'payload'
import { orSay } from '@/fields/kinds'
import { editorField, fileOrStaff, isEditorOrOwner, isStaff, nobody, ownerField, papersFor, roleOf, staffField } from '@/access'
import { UNSEEN } from '@/fields'
import { wordProblems } from '@/hooks/publishRules'
import { captions, captionsDoor } from '@/lib/captions'
import { lockAway, signedOnlyLocked } from '@/lib/closedStore'
import { certificateForAll, tickFalls, tickSeen } from '@/lib/openCertificate'
import { copyHere, edges, LONGEST } from '@/lib/edits'
import { filmProblem, filmThere, tidyFilm } from '@/lib/elsewhere'
import { kindOf, MEDIA_TYPES, PAPER_TYPES } from '@/lib/fileKinds'
import { detailProblems, mayBeShown, type MediaLike, soundProblems, standing } from '@/lib/mediaRules'
import { mediaUsage, paperUsage, restingOn, type Usage } from '@/lib/mediaUsage'
import { oneAtATime } from '@/lib/oneAtATime'
import { forgetCopies, forgetDeleted, forgetHidden } from '@/lib/pictures'
import { cameSilent, fileDoor, folder, forgetUpload, keepOnlyOurs, sayPlainly, uploadRules } from '@/lib/storage'
import { heldBack, papersKey } from '@/lib/stores'

const isAi = (_: unknown, s: { provenance?: string }) => s?.provenance === 'ai-extended'
const isOriginal = (_: unknown, s: { provenance?: string }) => s?.provenance === 'original'

const idOf = (v: unknown) => (v && typeof v === 'object' ? String((v as { id?: unknown }).id ?? '') : String(v ?? ''))
const titles = (used: Usage[]) => used.slice(0, 5).map((u) => u.title).join(', ') + (used.length > 5 ? ` and ${used.length - 5} more` : '')

/**
 * Only a new choice is looked at. A paper that was filed under another kind since keeps nobody from correcting a picture or
 * from taking it off the site. The site looks itself, because a contributor may copy a picture whose paper they may not see.
 */
const newly = (words: string): UploadFieldSingleValidation => (value, options) =>
  idOf(value) === idOf(options.previousValue) || orSay(words)(value, { ...options, overrideAccess: true })

/**
 * The owner approves one picture, made in one way from one original. When any of that changes, the approval was for
 * something else and falls. Who approved and when is written here, from the account that is signed in.
 */
const approval: CollectionBeforeChangeHook = async ({ data, originalDoc: before, req, operation }) => {
  const now = { ...(before ?? {}), ...data }
  const newFile = operation === 'update' && (Boolean(req.file) || ['filename', 'filesize', 'width', 'height'].some((k) => (now[k] ?? null) !== (before?.[k] ?? null)))
  if (newFile && before?.id) {
    const from = (await restingOn(req.payload, before.id, req)).filter((r) => r.as === 'original')
    if (from.length) throw new APIError(`This is the original of “${from[0].filename}”, so its file stays as it is. Upload the new photograph as an item of its own.`, 400, undefined, true)
    const was = kindOf('media', before.mimeType ?? ''), is = kindOf('media', now.mimeType ?? '')
    if (was !== is) throw new APIError(`This is a ${was}, and the places that show it are made for one. Upload the ${is} as an item of its own.`, 400, undefined, true)
  }
  if (now.provenance !== 'ai-extended') return { ...data, approved: false, approvedBy: null, approvedOn: null }
  const other = operation === 'update' && (newFile || idOf(now.sourceOriginal) !== idOf(before?.sourceOriginal) || ['provenance', 'aiTool', 'aiNote'].some((k) => (now[k] || '') !== (before?.[k] || '')) || filmThere(now.filmLink)?.player.split('?')[0] !== filmThere(before?.filmLink)?.player.split('?')[0])
  const given = data.approved === true && before?.approved !== true
  if (given) return { ...data, approvedBy: req.user ? (req.user as { name?: string | null }).name || (req.user as { email?: string }).email : null, approvedOn: new Date().toISOString() }
  const stands = now.approved === true && !other
  return { ...data, approved: stands, approvedBy: stands ? before?.approvedBy : null, approvedOn: stands ? before?.approvedOn : null }
}

/** What was made from an original leaves the site with it, and comes back with it. Nothing else about it changes, so it is not saved as if somebody had done so, and it keeps the time of its last save (`null` leaves it): whoever is saving it just then is not put off. */
const passOn: CollectionAfterChangeHook = async ({ data, doc, operation, previousDoc, req }) => {
  if (operation !== 'update') return doc
  const made = (await req.payload.find({ collection: 'media', where: { sourceOriginal: { equals: doc.id } }, limit: 0, pagination: false, depth: 0, req, overrideAccess: true })).docs
  // Whoever saves may want only a few boxes in the answer. The original is judged by all of them.
  const changed = made.map((m) => ({ m, now: standing(m, { ...previousDoc, ...data }, m.readyToPublish === true) })).filter(({ m, now }) => m.readyToPublish !== now.readyToPublish || (m.originalExpires ?? null) !== now.originalExpires)
  for (const { m, now } of changed) await req.payload.db.updateOne({ collection: 'media', id: m.id, data: { ...now, updatedAt: null }, req })
  await forgetCopies(req.payload, changed.filter(({ m, now }) => mayBeShown(m) && !mayBeShown({ ...m, ...now })).map(({ m }) => m))
  return doc
}

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Image or film', plural: 'Media library' },
  admin: {
    useAsTitle: 'filename', group: 'Library', listSearchableFields: ['filename', 'alt', 'caption'], pagination: { defaultLimit: 50 }, defaultColumns: ['filename', 'alt', 'provenance', 'readyToPublish', 'updatedAt'],
    description: 'Real photographs and film of Kirthi’s work, people and premises. An item can appear on the site once it has alt text and complete provenance.',
  },
  access: { read: fileOrStaff, create: isStaff, update: isStaff, delete: isEditorOrOwner },
  // What the house notes down about a picture does not travel with it to the pages that show it, nor do the entries it names.
  defaultPopulate: { peopleShown: false, consentPaper: false, usageRights: false, approvedBy: false, aiNote: false, sourceOriginal: false, piecesShown: false },
  endpoints: [
    fileDoor('media'), captionsDoor,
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
    mimeTypes: MEDIA_TYPES,
    staticDir: folder('media'),
    // Pictures come from the house, never from an address on the internet.
    pasteURL: false,
    focalPoint: true,
    adminThumbnail: 'thumb',
    resizeOptions: LONGEST,
    // Careful colour: the sparks inside a stone are two or three points wide, and without it they keep four tenths of their colour instead of eight. This copy is the only one the house has here.
    formatOptions: { format: 'webp', options: { quality: 86, smartSubsample: true } },
    imageSizes: [
      // Only two small sizes are made at upload. Every width a page needs is made on first request, in AVIF or WebP
      // as the browser prefers, and kept. That keeps an upload to a second or two instead of half a minute.
      // Both show the whole picture ("inside"): cut to a shape, an upright photograph from a phone would lose its top and bottom.
      { name: 'thumb', width: 320, fit: 'inside', formatOptions: { format: 'webp', options: { quality: 70 } } },
      { name: 'blur', width: 24, fit: 'inside', formatOptions: { format: 'webp', options: { quality: 30 } } },
    ],
  },
  hooks: {
    beforeOperation: [copyHere, uploadRules('media'), edges],
    afterOperation: [keepOnlyOurs],
    afterError: [forgetUpload, sayPlainly('media')],
    beforeChange: [
      approval,
      async ({ data, originalDoc, req, operation, collection }) => {
        // What a file is, the site has read for itself. An address belongs to a photograph: the frame of the film that is there.
        data.silent = req.file ? cameSilent(req) : Boolean(originalDoc?.silent)
        if (data.filmLink && !String(data.mimeType ?? originalDoc?.mimeType ?? '').startsWith('image/')) data.filmLink = null
        const merged = { ...(originalDoc ?? {}), ...data }
        const spared = !req.file && originalDoc?.readyToPublish === true && soundProblems(originalDoc).length > 0
        const needs = (m: MediaLike) => [...detailProblems(m), ...(spared ? [] : soundProblems(m))], missing = needs(merged)
        const from = merged.provenance === 'ai-extended' && idOf(merged.sourceOriginal)
        // Somebody else may have its original in hand at this very moment, and take it off the site. Then this waits until that is done, or that until this is.
        if (from) await oneAtATime(req, `media ${from}`)
        Object.assign(data, standing(merged, from ? await req.payload.findByID({ collection: 'media', id: from, depth: 0, disableErrors: true, req, overrideAccess: true }) : null, spared))
        // What nobody can see may keep a word that was banned since: it has to leave the site at once.
        const words = merged.withheld ? [] : await wordProblems(req, collection.fields, { alt: merged.alt, title: merged.title, caption: merged.caption, credit: merged.credit })
        if (words.length) throw new APIError(words.join(' '), 400, undefined, true)
        const contributor = roleOf(req) === 'contributor'
        if (operation === 'update' && originalDoc && (contributor || (missing.length && !needs(originalDoc).length))) {
          const used = (await mediaUsage(req.payload, originalDoc.id, req)).filter((u) => u.published)
          if (used.length && contributor) throw new APIError('This is shown on the site. An editor or the owner changes it.', 403, undefined, true)
          if (used.length) throw new APIError(`This is shown on the site (${titles(used)}), so it must stay complete. ${missing.join(' ')}${merged.provenance === 'ai-extended' && !merged.approved ? ' Upload a new version as an item of its own, have it approved, and then exchange it on the page.' : ''}`, 400, { used }, true)
        }
        return data
      },
    ],
    afterChange: [forgetHidden, passOn],
    afterDelete: [forgetDeleted],
    beforeDelete: [
      async ({ id, req }) => {
        const resting = await restingOn(req.payload, id, req)
        const made = resting.filter((r) => r.as === 'original'), film = resting.find((r) => r.as === 'poster')
        if (made.length) throw new APIError(`This original has items made from it (${made.map((r) => r.filename).join(', ')}). Delete those first, or keep the original.`, 400, undefined, true)
        if (film) throw new APIError(`This is the poster frame of the film “${film.filename}”. Choose another frame there first.`, 400, undefined, true)
        const used = await mediaUsage(req.payload, id, req)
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
    { name: 'sourceOriginal', label: 'The original it was made from', type: 'upload', relationTo: 'media', admin: { condition: isAi }, filterOptions: { provenance: { equals: 'original' } }, validate: newly('This is not marked as an original. Set its provenance first, or choose another.') },
    { type: 'row', admin: { condition: isAi }, fields: [{ name: 'aiTool', label: 'Tool used', type: 'text' }, { name: 'aiNote', label: 'What was done', type: 'textarea', access: { read: staffField } }] },
    { type: 'row', admin: { condition: isAi }, fields: [
      { name: 'approved', label: 'Approved by the owner', type: 'checkbox', access: { create: ownerField, update: ownerField }, admin: { description: 'Tick this only after comparing it with the original: the piece and the people in it are unchanged, and everyone shown has agreed in writing to work of this kind. The approval falls when the file, the film behind it, the original, the tool or the note is changed.' } },
      { name: 'approvedBy', label: 'Approved by', type: 'text', admin: { readOnly: true } },
      { name: 'approvedOn', label: 'Approved on', type: 'date', admin: { readOnly: true } },
    ] },
    { name: 'readyToPublish', label: 'Ready to appear on the site', type: 'checkbox', admin: { readOnly: true, position: 'sidebar' } },
    { name: 'whyNot', type: 'ui', admin: { position: 'sidebar', disableListColumn: true, components: { Field: '@/components/admin/WhyNot#WhyNot' } } },
    { name: 'withheld', label: 'Take it off the site', type: 'checkbox', access: { create: editorField, update: editorField }, admin: { position: 'sidebar', description: 'At once and everywhere, whatever pages use it, and with it every picture that was made from it. For example when somebody no longer wants to be shown. A film on YouTube or Vimeo still plays over there: take it down there too.' } },
    { name: 'originalExpires', type: 'date', admin: UNSEEN },
    {
      name: 'filmLink', label: 'The film is on YouTube or Vimeo', type: 'text', hooks: { beforeValidate: [({ value }) => tidyFilm(value)] }, validate: (v: string | null | undefined) => filmProblem(v),
      admin: { description: 'When this photograph is a frame of a film there, paste the address of the film. From then on it is that film wherever it is used: visitors see the photograph with a button, and nothing is asked of YouTube or Vimeo before they tap on it.', condition: (d) => String(d?.mimeType ?? '').startsWith('image/') },
    },
    { name: 'poster', label: 'Poster frame (film only)', type: 'upload', relationTo: 'media', filterOptions: { mimeType: { contains: 'image/' } }, admin: { description: 'A real frame from the film, with its own alt text and provenance.', condition: (d) => String(d?.mimeType ?? '').startsWith('video/') } },
    {
      name: 'captions', label: 'Captions (film only)', type: 'textarea',
      hooks: { beforeValidate: [({ value }) => (value && captions(value).words) || value] },
      validate: (value: string | null | undefined) => (value && captions(value).problem) || true,
      admin: {
        description: 'What is said in the film, for whoever cannot hear it. Choose the file that your film programme or a transcriber saves (.vtt or .srt), or paste its text. It is shown on the film. A film in which somebody speaks needs it.',
        condition: (d) => String(d?.mimeType ?? '').startsWith('video/'), components: { beforeInput: ['@/components/admin/CaptionsFile#CaptionsFile'] },
      },
    },
    { name: 'captionsThere', label: 'Its captions are on YouTube or Vimeo', type: 'checkbox', defaultValue: false, admin: { description: 'The captions of this film are made there, not here. Play it there once with the captions switched on before you tick this.', condition: (d) => Boolean(filmThere(d?.filmLink)) } },
    { name: 'nobodySpeaks', label: 'Nobody speaks in this film', type: 'checkbox', defaultValue: false, admin: { description: 'Then it needs no captions.', condition: (d) => Boolean(filmThere(d?.filmLink)) || (String(d?.mimeType ?? '').startsWith('video/') && !d?.silent) } },
    { name: 'silent', label: 'This film has no sound', type: 'checkbox', defaultValue: false, admin: UNSEEN },
    { type: 'collapsible', label: 'Details', admin: { initCollapsed: true, description: 'The caption and the credit stand below the picture where a page shows them. The title of a film is told to search engines. Everything else here is for your own records.' }, fields: [
      { name: 'title', type: 'text' }, { name: 'caption', type: 'text' }, { name: 'credit', type: 'text' },
      { type: 'row', fields: [{ name: 'location', type: 'text' }, { name: 'peopleShown', type: 'text', access: { read: staffField } }] },
      { name: 'consentPaper', label: 'The paper in which they agree', type: 'upload', relationTo: 'documents', access: { read: editorField }, filterOptions: { kind: { equals: 'Consent' } }, validate: newly('This paper is not filed as a consent. Change its kind first, or choose another.'), admin: { description: 'For your own records, when people can be recognised. The paper is kept as long as the photograph is there.' } },
      { name: 'piecesShown', type: 'relationship', relationTo: 'pieces', hasMany: true },
      { name: 'album', type: 'text', index: true, admin: { description: 'A folder name, to keep a large library tidy.' } },
      { name: 'tags', type: 'text', hasMany: true },
      { type: 'row', fields: [{ name: 'usageRights', type: 'text', access: { read: staffField } }, { name: 'rightsExpire', label: 'Last day it may be used', type: 'date', access: { read: staffField }, admin: { description: 'After this day it disappears from the site by itself.' } }] },
    ] },
  ],
}

/** Certificates, consent forms and other files. No page leads to them, except to a certificate that visitors may open (src/lib/openCertificate.ts). In which store they lie, and who can open them there: src/lib/closedStore.ts. */
export const Documents: CollectionConfig = {
  slug: 'documents',
  labels: { singular: 'Document', plural: 'Documents' },
  admin: { useAsTitle: 'filename', group: 'Library', defaultColumns: ['filename', 'title', 'kind', 'createdAt'],
    // What the house may upload here depends on whether there is a store with a lock.
    description: () => papersKey() ? 'Consent forms and certificate files. What is uploaded here lies in a locked store, where only staff who are signed in can open it. Visitors open a certificate only when you tick that they may. Contributors see and add certificates only.'
      : 'Certificate files. No page leads to them, but whoever has the exact address of a file can open it. So signed papers do not belong here yet: keep them in the house until the locked file store is set up. Contributors see and add certificates only.',
    components: { beforeListTable: ['@/components/admin/OpenPaper#OpenPapers'] },
  },
  access: { read: papersFor, create: isStaff, update: papersFor, delete: isEditorOrOwner },
  // A second copy of somebody’s consent would only be one more to find when it has to go.
  disableDuplicate: true,
  // Nothing on the way to the reader, and no browser on a shared computer, may keep a copy.
  endpoints: [fileDoor('papers'), lockAway, certificateForAll],
  hooks: {
    beforeOperation: [uploadRules('papers')],
    afterError: [forgetUpload, sayPlainly('papers')],
    beforeValidate: [({ data, req }) => {
      if (roleOf(req) === 'contributor' && data?.kind !== 'Certificate') throw new APIError('Contributors can add certificates: choose “Certificate” as the kind. Consent forms are added by an editor or the owner.', 403, undefined, true)
      return data
    }, signedOnlyLocked],
    beforeChange: [tickFalls], afterChange: [tickSeen],
    beforeDelete: [async ({ id, req }) => {
      const used = await paperUsage(req.payload, id, req)
      if (used.length) throw new APIError(`This paper belongs to ${titles(used)}, so it is kept as long as that is there. Delete that first, or choose another paper in it.`, 400, { used }, true)
    }],
  },
  upload: { mimeTypes: PAPER_TYPES, staticDir: folder('documents'), pasteURL: false, crop: false },
  fields: [
    { name: 'title', type: 'text' },
    // Where the kind decides whether a file may set out at all, it is chosen for each paper by itself: “Edit all” does not tell it to the browser's part (PaperKind.tsx).
    { name: 'kind', type: 'select', options: ['Consent', 'Certificate', 'Other'], admin: { disableBulkEdit: Boolean(heldBack(undefined)), description: 'Say what it is. A consent form stays between the owner and the editors.', components: { afterInput: [{ path: '@/components/admin/PaperKind#PaperKind', clientProps: { refused: heldBack('Consent') } }] } } },
    { name: 'visitorsMayOpen', label: 'Visitors may open it', type: 'checkbox', defaultValue: false, access: { create: editorField, update: editorField }, admin: { condition: (d) => d?.kind === 'Certificate', description: 'For the owner and editors. A piece or a “Certificate panel” on the site that names this certificate then has a link that opens it, for everybody. Look through it first: no name or address of a client may stand on it. Its file name is not shown.' } },
    { name: 'openPaper', type: 'ui', admin: { disableListColumn: true, components: { Field: '@/components/admin/OpenPaper#OpenPaper' } } },
  ],
}

/** Written by the site itself (src/lib/leftovers.ts). The owner sees what storage would not delete; the rest is gone within a day. */
export const Leftovers: CollectionConfig = {
  slug: 'leftovers',
  labels: { singular: 'File to be deleted', plural: 'Files to be deleted' },
  admin: { useAsTitle: 'path', group: 'Settings', defaultColumns: ['path', 'library', 'tries', 'updatedAt'], description: 'Files that nothing uses any more and that the file store did not delete when it was asked. The site asks again every night. A file leaves this list when it is gone.', hidden: ({ user }) => (user as { role?: string } | null)?.role !== 'owner' },
  access: { read: ({ req }) => roleOf(req) === 'owner' && { tries: { greater_than: 0 } }, create: nobody, update: nobody, delete: nobody },
  fields: [
    { name: 'path', label: 'Address in the file store', type: 'text', required: true, index: true },
    { name: 'library', label: 'What it was', type: 'select', required: true, options: [{ label: 'A paper', value: 'documents' }, { label: 'A photograph or film', value: 'media' }] },
    { name: 'tries', label: 'How often it was asked', type: 'number', index: true },
  ],
}
