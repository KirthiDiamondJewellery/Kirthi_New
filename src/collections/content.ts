import type { ArrayFieldValidation, CollectionBeforeChangeHook, CollectionBeforeDeleteHook, CollectionConfig, Field, NumberFieldSingleValidation, SelectFieldSingleValidation, TextFieldSingleValidation } from 'payload'
import { APIError } from 'payload'
import { array, select, text } from 'payload/shared'
import { contentAccess, isEditorOrOwner, isOwner, isStaff, listAccess, nobody, staffField } from '@/access'
import { layout } from '@/blocks'
import { consent, featured, gallery, lastReviewed, media, NOT_YET, place, rupees, seoTab, slug, sortOrder, UNSEEN, whole } from '@/fields'
import { webLink } from '@/fields/links'
import { notWhileUsed } from '@/hooks/inUse'
import { figuresWhole, isHuid, pieceProblems, priceSaidTwice, staysWhileTaken, staysWithOrders, tidyHuid, tidyNumber } from '@/hooks/pieces'
import { noteSeveral, publishRules } from '@/hooks/publishRules'
import { indexNow } from '@/hooks/indexNow'
import { clearRedirectAt, forgetAddresses, redirectOnSlugChange, rememberPublishedSlug } from '@/hooks/slugRedirect'
import { mailNow } from '@/jobs/mailEnquiry'
import { addressesNow } from '@/lib/addresses'
import { takeBackConsent } from '@/lib/consent'
import { numberProblem, phoneProblem } from '@/lib/contact'
import { lookForPerson } from '@/lib/look'
import { kindKey, type KindWords } from '@/lib/kinds'
import { MARKS, oneAfterTheOther, RIGHT, tidyMarks, withItsMails } from '@/lib/marks'
import { plansCarriedOut } from '@/lib/plans'
import { comesDown, knownState, restoredAsDraft } from '@/lib/draftSave'
import { doubledDay, isTime, WEEK, type Opening } from '@/lib/hours'
import { indiaDate } from '@/lib/india'
import { nameTheEntries, noteOpened } from '@/lib/record'
import { pieceNow } from '@/lib/orders/staffEndpoints'
import { LABOUR_MOST, LABOUR_WAYS, labourRefused, NO_GOLD, PURITIES, type Priced, purityInWords, USUAL_PURITY } from '@/lib/pricing'
import { redirectProblem, tidyAddress } from '@/lib/redirects'

/** What is typed is saved as soon as the hands rest for a moment. What is deleted can be brought back for a month (see src/lib/tidy.ts). */
const drafts = { drafts: { autosave: { interval: 800, showSaveDraftButton: true }, schedulePublish: true }, maxPerDoc: 50 }
const page = (pathFor: (slug: string) => string, opts: Parameters<typeof publishRules>[0] = {}) => ({
  versions: drafts, trash: true,
  access: contentAccess,
  hooks: { beforeOperation: [noteSeveral, comesDown], beforeValidate: [restoredAsDraft, knownState], beforeChange: [rememberPublishedSlug, publishRules(opts)], afterChange: [redirectOnSlugChange(pathFor), clearRedirectAt(pathFor), indexNow(pathFor), plansCarriedOut], afterDelete: opts.consent ? [forgetAddresses(pathFor)] : [] },
})
const tabs = (...t: { label: string; fields: Field[]; description?: string }[]): Field => ({ type: 'tabs', tabs: [...t, seoTab] })
const row = (...fields: Field[]): Field => ({ type: 'row', fields })
/** What a customer sent. Shown to staff, never changed by them. */
const sent = (field: Field): Field => ({ ...field, access: { update: () => false } }) as Field
/** A number that stands for one piece alone, and the paper that goes with it. A copy starts without them. */
const ofOnePiece = { beforeDuplicate: [() => null] }
/** Offers the kinds of pieces that are there already, and a first list. Any other word is taken as well. */
const KINDS_OFFERED = '@/components/admin/KindsOffered#KindsOffered'
const eachKindOnce: ArrayFieldValidation = (v, o) => {
  const keys = ((v ?? []) as KindWords[]).map((r) => kindKey(r.kind)), i = keys.findIndex((k, n) => k && keys.indexOf(k) !== n)
  return i < 0 ? array(v, o) : `“${(v as KindWords[])[i].kind}” stands here twice. Keep one of the two rows.`
}
const piecePage = page((s) => `/shop/${s}`, { fair: true, more: pieceProblems })
const amount = rupees(1, 'Write the whole amount in rupees, for example 120000.')
const wholeLabour = rupees(100, 'Write the labour of the whole piece in rupees, for example 11200. For a per cent of the gold, or rupees for each gram, choose that under “How it is reckoned”.')
/** What the number of the labour can be depends on how it is reckoned. Far more than is usual is asked about beside the price (labourDoubt). */
const labour: NumberFieldSingleValidation = (v, o) => {
  const by = (o.siblingData as Priced).labourBy
  return by === 'percent' ? !v || (Number(v) > 0 && Number(v) <= LABOUR_MOST) || `Write the per cent of the gold as a number from 0 to ${LABOUR_MOST}, for example 14.` : by === 'gram' ? !v || Number(v) > 0 || 'Write the rupees for each gram of gold, for example 850.' : wholeLabour(v, o)
}
const labourBy: SelectFieldSingleValidation = (v, o) => labourRefused({ ...(o.siblingData as Priced), labourBy: v as Priced['labourBy'] }) ?? select(v, o)

export const Pieces: CollectionConfig = {
  slug: 'pieces',
  labels: { singular: 'Piece', plural: 'Pieces' },
  admin: { useAsTitle: 'name', group: 'The Boutique', defaultColumns: ['name', 'reference', 'sold', '_status'], listSearchableFields: ['name', 'reference'], description: 'Every piece here is added by the house. The Boutique shows nothing until a piece is published.',
    components: { views: { edit: { now: { path: '/now', Component: '@/components/admin/PieceNow#PieceNowTab', tab: { label: 'Sold or held', href: '/now' } } } } } },
  ...piecePage,
  hooks: { ...piecePage.hooks, beforeOperation: [figuresWhole, ...piecePage.hooks.beforeOperation], beforeChange: [...piecePage.hooks.beforeChange, staysWhileTaken, priceSaidTwice], beforeDelete: [staysWithOrders] },
  endpoints: [{ path: '/:id/now', method: 'post', handler: pieceNow }],
  fields: [
    { name: 'sold', label: 'Sold or held', type: 'ui', admin: { position: 'sidebar', components: { Field: '@/components/admin/PieceNow#PieceNow', Cell: '@/components/admin/PieceNow#PieceNowCell' } } },
    { name: 'name', type: 'text', required: true },
    ...slug('name'),
    tabs(
      { label: 'The piece', fields: [
        row({ name: 'reference', label: 'Reference number', type: 'text', hooks: ofOnePiece }, { name: 'category', label: 'Kind of piece', type: 'text', admin: { description: 'Choose one, or write a word of your own.', components: { afterInput: [KINDS_OFFERED] } } }),
        { name: 'collection', type: 'relationship', relationTo: 'collections', admin: { description: 'The piece is shown on the page of this collection, after those chosen there.' } },
        { name: 'shortDescription', type: 'textarea' },
        { name: 'description', type: 'richText' },
        { name: 'designStory', type: 'richText' },
      ] },
      { label: 'Images and film', fields: [
        { name: 'images', type: 'array', admin: { description: 'The first image is the main one. Each image needs alt text and provenance in the media library.' }, fields: [
          media('image', 'Image', undefined, { required: true }),
          { name: 'role', type: 'select', defaultValue: 'detail', options: [{ label: 'Hero', value: 'hero' }, { label: 'On the body', value: 'on-body' }, { label: 'Detail', value: 'detail' }, { label: 'Scale', value: 'scale' }, { label: 'Sketch', value: 'sketch' }, { label: 'Packaging', value: 'packaging' }], admin: { description: '“Hero” is the photograph that stands beside the sketch when both are there. In lists the first photograph is shown. The other names are for your own order.' } },
        ] },
        media('film', 'Film'),
        gallery('spin', '360-degree spin frames', `Frames in order, if supplied. ${NOT_YET}`),
      ] },
      { label: 'Metal and stones', fields: [
        row({ name: 'metal', type: 'text' }, { name: 'dimensions', type: 'text' }),
        row({ name: 'grossWeight', label: 'Gross weight (g)', type: 'number' }, { name: 'netWeight', label: 'Net weight (g)', type: 'number' }),
        row({ name: 'huid', label: 'HUID', type: 'text', hooks: { ...ofOnePiece, beforeValidate: [tidyHuid] }, validate: isHuid, admin: { description: 'Six letters or digits. For a pair, or a piece with parts that come off, one for each, with commas between them.' } },
          { name: 'hallmarkExempt', label: 'Needs no HUID, because it is', type: 'select', options: [{ label: 'Under 2 grams', value: 'under-2-grams' }, { label: 'Kundan, Polki or Jadau work', value: 'kundan-polki-jadau' }] }),
        { name: 'isRing', label: 'This is a ring', type: 'checkbox', admin: { description: 'A ready ring needs its size and its inner diameter before it can be bought online.' } },
        row({ name: 'sizes', label: 'Size', type: 'text' }, { name: 'ringInside', label: 'Inner diameter in millimetres', type: 'number', min: 12, max: 25, admin: { condition: (d) => Boolean(d?.isRing) } }),
        { name: 'stones', type: 'array', admin: { description: 'One row for each kind of stone.' }, fields: [
          row({ name: 'type', type: 'text', required: true }, { name: 'shape', type: 'text' }, { name: 'count', type: 'number' }),
          row({ name: 'carat', type: 'number' }, { name: 'colour', type: 'text' }, { name: 'clarity', type: 'text' }, { name: 'cut', type: 'text' }),
          row({ name: 'origin', type: 'select', options: [{ label: 'Natural', value: 'natural' }, { label: 'Laboratory-grown', value: 'laboratory-grown' }], admin: { description: 'Has to be said of a diamond, Polki too.' } }, { name: 'treatment', label: 'Treatment, if any', type: 'text' }),
          { name: 'setting', label: 'Setting style', type: 'text' },
        ] },
        row({ name: 'certificateLab', label: 'Certificate laboratory', type: 'select', options: ['GIA', 'IGI', 'Other'], hooks: ofOnePiece }, { name: 'certificateNumber', type: 'text', hooks: { ...ofOnePiece, beforeValidate: [tidyNumber] }, admin: { description: 'Of another laboratory its name stands in front, for example SGL 204417. Several reports have a comma between them.' } }),
        { name: 'certificateFile', type: 'upload', relationTo: 'documents', hooks: ofOnePiece, admin: { description: NOT_YET } },
      ] },
      { label: 'Price', description: 'The price is worked out for you: the gold at today\'s rate, plus what you enter here for diamonds, coloured stones, labour and hallmarking, plus GST. It follows the gold rate by itself.', fields: [
        row({ name: 'goldWeight', label: 'Gold weight to charge (g)', type: 'number', min: 0, admin: { description: 'Usually the net weight.' } }, { name: 'goldPurity', label: 'Gold purity', type: 'select', defaultValue: USUAL_PURITY, options: [...PURITIES.map((value) => ({ label: purityInWords(value)!, value })), { label: 'No gold in this piece', value: NO_GOLD }], admin: { description: 'Gold of 18, 22 and 24 carat follows the rate of the day. The others need a fixed price.' } }),
        row({ name: 'diamondValue', label: 'Diamonds (Rs)', type: 'number', min: 0, validate: amount }, { name: 'colouredStoneValue', label: 'Coloured stones (Rs)', type: 'number', min: 0, validate: amount }, { name: 'hallmarkCharge', label: 'Hallmarking (Rs, before GST)', type: 'number', min: 0, validate: amount }),
        row({ name: 'labour', label: 'Labour', type: 'number', min: 0, validate: labour, admin: { components: { Description: '@/components/admin/LabourMeans#LabourMeans' } } },
          { name: 'labourBy', label: 'How it is reckoned', type: 'select', defaultValue: 'amount', validate: labourBy, options: LABOUR_WAYS }),
        { name: 'pricePreview', type: 'ui', admin: { disableListColumn: true, components: { Field: '@/components/admin/PriceToday#PriceToday' } } },
        { name: 'sellingMode', label: 'How it is sold', type: 'radio', defaultValue: 'buy', options: [{ label: 'Buy online, or enquire', value: 'buy' }, { label: 'By enquiry only', value: 'enquire' }], admin: { description: 'Once online buying is open, every piece can be bought unless you choose otherwise here.' } },
        row({ name: 'price', label: 'Fixed price instead (Rs, including GST)', type: 'number', min: 1, validate: whole(1), admin: { description: 'Leave empty to use the worked-out price. Fill only for a piece whose price should not follow the gold rate.' } },
          { name: 'priceAgain', label: 'The same price once more', type: 'number', min: 0, admin: { condition: (d) => Boolean(d?.price), description: 'Asked for when the fixed price is new, or differs by more than a fifth from the last one on the site.' } }),
        { name: 'priceNote', type: 'text', admin: { description: 'Stands behind “including GST”.' } },
        { name: 'availability', type: 'select', defaultValue: 'available', options: [{ label: 'Available', value: 'available' }, { label: 'Made to order', value: 'made-to-order' }], admin: { description: 'That a piece is sold is not chosen here. It is said on the tab “Sold or held”, or by an order.' } },
        row({ name: 'promiseDays', label: 'Delivered within how many days of payment?', type: 'number', validate: whole(1, 120), admin: { description: 'Needed for “Made to order”. Empty for a ready piece: the usual number of days.' } }, { name: 'leadTime', type: 'text', admin: { description: 'In words. Shown only while the piece cannot be bought online.' } }),
        { name: 'liesAt', label: 'Which boutique has it', type: 'relationship', relationTo: 'boutiques', hooks: ofOnePiece, admin: { description: 'Needed before a ready piece can be bought online. It is never said on the site.' } },
        { name: 'customisable', label: 'Made-to-order and customisable options', type: 'textarea' },
        { name: 'care', label: 'Care notes', type: 'textarea' },
      ] },
      { label: 'Related', fields: [
        { name: 'relatedPieces', type: 'relationship', relationTo: 'pieces', hasMany: true },
        { name: 'bridalStories', type: 'relationship', relationTo: 'bridal-stories', hasMany: true },
        layout('Optional extra content below the piece.'),
      ] },
    ),
    ...featured,
  ],
}

export const Collections: CollectionConfig = {
  slug: 'collections',
  admin: { useAsTitle: 'name', group: 'The Boutique' },
  ...page((s) => `/shop/collections/${s}`),
  fields: [
    { name: 'name', type: 'text', required: true },
    ...slug('name'),
    tabs({ label: 'The collection', fields: [
      { name: 'concept', type: 'richText' }, media('hero', 'Hero image or film'), { name: 'season', label: 'Season or year', type: 'text' },
      gallery('films', 'Films', 'Any number of films for this collection.'),
      { name: 'pieces', label: 'Pieces, in order', type: 'relationship', relationTo: 'pieces', hasMany: true, admin: { description: 'These come first. A piece that names this collection itself follows them without being chosen here.' } },
      layout(),
    ] }),
    sortOrder,
  ],
}

export const Journal: CollectionConfig = {
  slug: 'journal',
  labels: { singular: 'Journal article', plural: 'Journal articles' },
  admin: { useAsTitle: 'title', group: 'Writing', defaultColumns: ['title', 'author', 'publishedOn', '_status'] },
  ...page((s) => `/journal/${s}`),
  fields: [
    { name: 'title', type: 'text', required: true },
    ...slug(),
    tabs(
      { label: 'Article', fields: [
        { name: 'subtitle', type: 'text' },
        { name: 'summary', type: 'textarea', required: true },
        { name: 'directAnswer', type: 'textarea', required: true, admin: { description: 'The question answered plainly in 40 to 60 words. AI assistants quote it.' } },
        media('cover', 'Cover image or film'),
        gallery('films', 'Films', 'Films for this article. They can also be placed anywhere in the text below.'),
        layout('The article itself. Text, images, galleries and film in any order.'),
        { name: 'takeaways', label: 'Key takeaways', type: 'array', fields: [{ name: 'text', type: 'text', required: true }] },
        { name: 'sources', label: 'Sources and citations', type: 'array', fields: [row({ name: 'title', type: 'text', required: true }, webLink('url'))] },
      ] },
      { label: 'Details', fields: [
        { name: 'author', type: 'relationship', relationTo: 'authors', required: true },
        row({ name: 'category', type: 'text' }, { name: 'tags', type: 'text', hasMany: true, admin: { description: NOT_YET } }),
        row({ name: 'publishedOn', type: 'date', hooks: { beforeDuplicate: [() => null], beforeChange: [({ value, data }) => value ?? (data?._status === 'published' ? `${indiaDate(new Date())}T12:00:00.000Z` : null)] }, admin: { description: 'Filled in on the day it is first published.' } }, { name: 'updatedOn', type: 'date', hooks: { beforeDuplicate: [() => null] } }),
        { name: 'readingTime', label: 'Reading time in minutes', type: 'number', admin: { description: 'Worked out from the text if left empty.' } },
        { name: 'faqs', type: 'relationship', relationTo: 'faqs', hasMany: true },
        { name: 'relatedPieces', type: 'relationship', relationTo: 'pieces', hasMany: true },
        { name: 'relatedArticles', type: 'relationship', relationTo: 'journal', hasMany: true, admin: { description: 'Chosen automatically if left empty.' } },
      ] },
    ),
    ...featured,
  ],
}

export const BridalStories: CollectionConfig = {
  slug: 'bridal-stories',
  labels: { singular: 'Bridal story', plural: 'Bridal stories' },
  admin: { useAsTitle: 'title', group: 'Stories' },
  // What travels with a story when something else points to it. The consent record never does.
  defaultPopulate: { title: true, slug: true, _status: true, deletedAt: true },
  ...page((s) => `/brides/${s}`, { consent: true }),
  endpoints: [{ path: '/:id/consent-taken-back', method: 'post', handler: (req) => takeBackConsent(req, 'bridal-stories') }],
  fields: [
    { name: 'title', type: 'text', required: true },
    ...slug(),
    tabs(
      { label: 'The story', fields: [
        { name: 'brideName', label: 'The bride’s name or initials, as she permits', type: 'text' },
        consent,
        row({ name: 'weddingDate', type: 'date', admin: { description: 'Day, month, year, with strokes: 15/08/2026. The page shows the month and the year, never the day.' } }, { name: 'location', type: 'text' }, { name: 'venue', type: 'text' }),
        { name: 'tradition', label: 'Tradition and ceremony', type: 'text' },
        media('hero', 'Hero image or film'),
        layout('The story.'),
        { name: 'quote', label: 'A quote from the bride or family', type: 'textarea' },
      ] },
      { label: 'Photographs and film', fields: [gallery('gallery', 'Photographs'), gallery('films', 'Films'), gallery('sketches', 'Design notes and sketches')] },
      { label: 'The pieces', fields: [
        { name: 'pieces', label: 'Pieces worn', type: 'relationship', relationTo: 'pieces', hasMany: true },
        { name: 'piecesDescribed', label: 'Or describe them', type: 'array', fields: [{ name: 'name', type: 'text', required: true }, { name: 'description', type: 'textarea' }, media('image', 'Photograph')] },
        { name: 'timeTaken', label: 'How long it took', type: 'text' },
        { name: 'credits', type: 'array', fields: [row({ name: 'role', type: 'text', required: true }, { name: 'name', type: 'text', required: true }, webLink('link'))] },
      ] },
    ),
    ...featured,
  ],
}

export const CaseStudies: CollectionConfig = {
  slug: 'case-studies',
  labels: { singular: 'Custom commission', plural: 'Custom commissions' },
  admin: { useAsTitle: 'title', group: 'Stories', description: 'A commission told from brief to finished piece. Needs the client’s consent.' },
  defaultPopulate: { title: true, slug: true, _status: true, deletedAt: true },
  ...page((s) => `/bespoke/${s}`, { consent: true }),
  endpoints: [{ path: '/:id/consent-taken-back', method: 'post', handler: (req) => takeBackConsent(req, 'case-studies') }],
  fields: [
    { name: 'title', type: 'text', required: true },
    ...slug(),
    tabs({ label: 'The commission', fields: [
      consent,
      { name: 'brief', label: 'The client’s brief', type: 'richText' },
      gallery('sketches', 'Sketches'), gallery('cad', 'The computer model (CAD renders)'),
      { name: 'stoneSelection', label: 'The choice of stone', type: 'richText' },
      { name: 'making', label: 'The making, in stages', type: 'array', fields: [{ name: 'title', type: 'text', required: true }, { name: 'text', type: 'textarea' }, media('media', 'Photograph or film')] },
      gallery('finished', 'The finished piece'),
      row({ name: 'timeTaken', label: 'How long it took', type: 'text' }, { name: 'clientQuote', label: 'The client’s words', type: 'textarea' }),
      layout(),
    ] }),
    ...featured,
  ],
}

const opens: TextFieldSingleValidation = (v) => isTime(v) || 'Write the time as 10:00 or 19:30.'
const closes: TextFieldSingleValidation = (v, { siblingData }) => (!isTime(v) ? 'Write the time as 10:00 or 19:30.' : v > ((siblingData as Partial<Opening>).opens ?? '') || 'This is not later than the time the boutique opens.')
/** On a special day the boutique is closed, or its hours are written: a visitor must not have to guess. */
const special = (rule: TextFieldSingleValidation): TextFieldSingleValidation => (v, args) => ((args.siblingData as { closed?: boolean }).closed ? true : v ? rule(v, args) : 'Write the opening times of this day, or tick Closed.')
const openThen = (_: unknown, row: { closed?: boolean }) => !row?.closed
/** Whoever taps "Call" is connected with what stands here, so it has to be one number, and one that can be dialled. */
const dialled: TextFieldSingleValidation = (v, args) => { const asked = text(v, args); return asked === true ? phoneProblem(v) : asked }
const eachDayOnce: ArrayFieldValidation = (rows, args) => (Array.isArray(rows) && doubledDay(rows as Opening[])) || array(rows, args)

export const Boutiques: CollectionConfig = {
  slug: 'boutiques',
  admin: { useAsTitle: 'name', group: 'The house', description: 'Name, address and phone are written once here and shown the same everywhere.' },
  ...page((s) => `/${s}`),
  fields: [
    { name: 'name', type: 'text', required: true },
    ...slug('name', { root: true }),
    tabs(
      { label: 'Address and contact', fields: [
        { name: 'streetAddress', type: 'textarea', required: true },
        row({ name: 'locality', label: 'City', type: 'text', required: true }, { name: 'region', label: 'State', type: 'text' }, { name: 'postalCode', label: 'PIN code', type: 'text' }),
        row({ name: 'latitude', type: 'number', min: -90, max: 90 }, { name: 'longitude', type: 'number', min: -180, max: 180 }),
        row({ name: 'phone', type: 'text', required: true, validate: dialled, admin: { placeholder: '+91 98765 43210' } }, { name: 'whatsapp', type: 'text', validate: numberProblem, admin: { placeholder: '+91 98765 43210' } }, { name: 'email', type: 'email' }),
        row(webLink('mapUrl', { label: 'Map link' }), webLink('directionsUrl', { label: 'Directions link' })),
        row({ name: 'parking', type: 'textarea' }, { name: 'landmarks', type: 'textarea' }),
      ] },
      { label: 'Hours', fields: [
        { name: 'hours', label: 'Opening hours', type: 'array', required: true, minRows: 1, validate: eachDayOnce, admin: { description: 'One line for all days with the same hours. A day with a break has two lines. Days on no line are shown as closed.' },
          fields: [{ name: 'days', type: 'select', hasMany: true, required: true, options: [...WEEK] }, row({ name: 'opens', type: 'text', required: true, admin: { placeholder: '10:00' }, validate: opens }, { name: 'closes', type: 'text', required: true, admin: { placeholder: '19:00' }, validate: closes })] },
        { name: 'exceptions', label: 'Holidays and special days', type: 'array', admin: { description: 'Shown on the page of the boutique until the day has passed, on its card from two weeks before, and passed on to search engines.' },
          fields: [row({ name: 'date', type: 'date', required: true }, { name: 'closed', type: 'checkbox' }), row({ name: 'opens', type: 'text', admin: { placeholder: '10:00', condition: openThen }, validate: special(opens) }, { name: 'closes', type: 'text', admin: { placeholder: '14:00', condition: openThen }, validate: special(closes) }), { name: 'note', type: 'text', admin: { description: 'For example the name of the holiday.' } }] },
      ] },
      { label: 'The boutique', fields: [
        { name: 'introduction', type: 'textarea', admin: { description: 'Two or three sentences, shown after the address: how to find the door, and what one can do there.' } },
        gallery('interior', 'Interior photographs'), gallery('exterior', 'Exterior photographs'), gallery('films', 'Films', 'Any number of films of the boutique.'),
        { name: 'team', type: 'relationship', relationTo: 'people', hasMany: true },
        row({ name: 'services', type: 'text', hasMany: true }, { name: 'languages', type: 'text', hasMany: true, admin: { description: 'Spoken at this boutique, for example English, Malayalam. Search engines are told, too.' } }),
        { name: 'enquiryEmail', label: 'Send enquiries for this boutique to', type: 'email' },
        place,
        layout(),
      ] },
    ),
  ],
}

export const Pages: CollectionConfig = {
  slug: 'pages',
  admin: { useAsTitle: 'title', group: 'Pages', defaultColumns: ['title', 'slug', '_status'], description: 'Heritage, Methodology, Maison, Custom Jewellery, Brides and the rest, each built from sections. An entry with the address shop, journal or contact holds the words of The Boutique, The Journal or Contact.' },
  ...page((s) => `/${s}`),
  fields: [
    { name: 'title', type: 'text', required: true },
    ...slug('title', { root: true }),
    tabs({ label: 'Content', fields: [
      { name: 'kicker', type: 'text' }, { name: 'introduction', type: 'textarea' },
      { name: 'whenEmpty', label: 'While nothing is listed', type: 'group', admin: { description: 'Shown in place of the list as long as nothing is published. Left empty, the standard words are shown.', condition: (d) => d?.slug === 'shop' || d?.slug === 'journal' }, fields: [{ name: 'title', type: 'text' }, { name: 'text', type: 'textarea' }] },
      { type: 'collapsible', label: 'Kinds', admin: { initCollapsed: true, condition: (d) => d?.slug === 'shop', description: 'Words for the page of a kind of piece, for example Ring. Each kind gets its page by itself from twelve pieces on. All of this may stay empty.' }, fields: [
        { name: 'kinds', label: 'Words for a kind', labels: { singular: 'Kind', plural: 'Kinds' }, type: 'array', validate: eachKindOnce, fields: [
          row({ name: 'kind', label: 'Kind of piece', type: 'text', required: true, admin: { description: 'As it stands on the pieces.', components: { afterInput: [KINDS_OFFERED] } } }, { name: 'name', label: 'Name above the list', type: 'text', admin: { description: 'Left empty: the plural, for example Rings.' } }),
          { name: 'text', label: 'Two sentences beneath the name', type: 'textarea' },
          { name: 'seoTitle', label: 'Title for search engines', type: 'text', admin: { description: 'Left empty: the name, and “with their prices”.' } },
          { name: 'seoDescription', label: 'Description for search engines', type: 'textarea' },
        ] },
      ] },
      { type: 'collapsible', label: 'Main film', admin: { description: 'One film shown large at the top of the page, with controls. On Our Methodology this is the film of the whole process.' }, fields: [
        media('mainFilm', 'Film'), { name: 'mainFilmStreamUrl', label: 'Or a streaming link', type: 'text', admin: UNSEEN }, media('mainFilmPoster', 'Poster frame', 'A real frame from the film.'), { name: 'mainFilmTitle', label: 'Title shown with the film', type: 'text' },
      ] },
      layout(),
    ] }),
  ],
}

export const Policies: CollectionConfig = {
  slug: 'policies',
  labels: { singular: 'Policy', plural: 'Policies' },
  admin: { useAsTitle: 'title', group: 'Pages' },
  ...page((s) => `/${s}`, { fair: true }),
  fields: [
    { name: 'title', type: 'text', required: true },
    ...slug('title', { root: true }),
    lastReviewed('Shown on the page. Update it whenever the wording is checked.'),
    tabs({ label: 'Policy', fields: [{ name: 'summary', type: 'textarea' }, { name: 'body', type: 'richText', required: true }] }),
  ],
}

export const Faqs: CollectionConfig = {
  slug: 'faqs',
  labels: { singular: 'Question', plural: 'Questions and answers' },
  admin: { useAsTitle: 'question', group: 'Writing', defaultColumns: ['question', 'category', 'lastReviewed', '_status'] },
  versions: drafts, trash: true, access: contentAccess, hooks: { beforeOperation: [noteSeveral, comesDown], beforeValidate: [restoredAsDraft, knownState], beforeChange: [publishRules()], afterChange: [plansCarriedOut] },
  fields: [
    { name: 'question', type: 'text', required: true },
    { name: 'answer', label: 'Direct answer', type: 'textarea', required: true, admin: { description: '40 to 60 words that answer the question on their own.' } },
    { name: 'detail', type: 'richText' },
    row({ name: 'category', type: 'text', admin: { description: 'For finding it in this list. Not shown on the site.' } }, { name: 'sortOrder', type: 'number', admin: { description: 'The order in which AI assistants read them. On a page, the order is set in its section.' } }),
    lastReviewed('When the wording was last checked, for your own records. Not shown on the site.'),
  ],
}

const list = (slug: string, singular: string, plural: string, group: string, useAsTitle: string, fields: Field[], hooks: { beforeChange?: CollectionBeforeChangeHook[]; beforeDelete?: CollectionBeforeDeleteHook[] } = {}): CollectionConfig => ({
  slug, labels: { singular, plural }, trash: true, admin: { useAsTitle, group }, access: listAccess, hooks: { ...hooks, beforeChange: [...(hooks.beforeChange ?? []), publishRules({ always: true })] }, fields,
})

export const Authors = list('authors', 'Author', 'Authors', 'Writing', 'name', [
  { name: 'name', type: 'text', required: true }, { name: 'credentials', type: 'text', required: true }, media('portrait', 'Portrait'), { name: 'biography', type: 'textarea' },
], notWhileUsed('authors'))
export const People = list('people', 'Person', 'People', 'The house', 'name', [
  { name: 'name', type: 'text', required: true }, { name: 'role', type: 'text', required: true }, media('portrait', 'Portrait'), { name: 'biography', type: 'textarea' }, { name: 'credentials', type: 'text' }, place,
])
export const Timeline = list('timeline', 'Timeline entry', 'Timeline', 'The house', 'title', [
  row({ name: 'year', type: 'text', required: true, admin: { description: 'Such as 1975, or Since 1975. The entries stand in order of year; one without a year, such as Today, comes last.' } }, { name: 'title', type: 'text', required: true }), { name: 'text', type: 'textarea' }, media('media', 'Image or film'),
])
export const Techniques = list('techniques', 'Craft technique', 'Craft techniques', 'The house', 'name', [
  { name: 'name', type: 'text', required: true }, { name: 'explanation', type: 'textarea', required: true }, gallery('photographs', 'Photographs'), media('film', 'Film'), place,
])
export const Testimonials = list('testimonials', 'Testimonial or press mention', 'Testimonials and press', 'Stories', 'source', [
  { name: 'kind', type: 'select', defaultValue: 'testimonial', options: [{ label: 'Testimonial', value: 'testimonial' }, { label: 'Press mention', value: 'press' }] },
  { name: 'source', label: 'Who said it, or the publication', type: 'text', required: true }, { name: 'text', label: 'Text or excerpt', type: 'textarea', required: true },
  row({ name: 'date', type: 'date', admin: { description: 'Shown after the name, if filled in.' } }, webLink('link', { description: 'For a press mention: the address where it was printed. Required before it can appear.' })), media('logo', 'Publication logo', NOT_YET),
  // A copy is about somebody else, who has not been asked yet.
  { name: 'consentConfirmed', label: 'The person has agreed to be quoted', type: 'checkbox', hooks: { beforeDuplicate: [() => false] }, admin: { condition: (_, s) => s?.kind !== 'press', description: 'Until this is ticked, the words appear nowhere on the site.' } },
], notWhileUsed('testimonials'))

export const Redirects: CollectionConfig = {
  slug: 'redirects',
  admin: { useAsTitle: 'from', group: 'Settings', defaultColumns: ['from', 'to', 'gone', 'note'], description: 'Old addresses that should lead somewhere new. Each must reach its page in one step. While its new page is not published, a redirect rests and the old address shows “This page is not here”.' },
  access: { read: isStaff, create: isEditorOrOwner, update: isEditorOrOwner, delete: isEditorOrOwner },
  hooks: {
    beforeChange: [
      async ({ data, req, originalDoc, context }) => {
        const typed = { from: String(data.from ?? originalDoc?.from ?? ''), to: String(data.to ?? originalDoc?.to ?? '') }
        data.from = tidyAddress(typed.from)
        if (data.to) data.to = tidyAddress(data.to)
        // Only a remark was changed: the rule itself was judged when it was made, and may be waiting for its page.
        const same = originalDoc && data.from === originalDoc.from && (data.to ?? originalDoc.to) === originalDoc.to && Boolean(data.gone ?? originalDoc.gone) === Boolean(originalDoc.gone)
        if (context?.skipChecks || same) return data
        const all = await req.payload.find({ collection: 'redirects', limit: 5000, depth: 0, req, overrideAccess: true })
        const others = all.docs.filter((d) => d.id !== originalDoc?.id) as never[]
        // Asked of what was typed: once an address is tidied up, nobody can see that it had a question mark.
        const merged = { ...(originalDoc ?? {}), ...data, ...typed } as { from: string; to: string; gone?: boolean }
        if (!merged.gone && !merged.to) throw new APIError('Say where this address should lead, or mark it as removed.', 400, undefined, true)
        const problem = redirectProblem(merged, others, { site: process.env.NEXT_PUBLIC_SITE_URL, live: await addressesNow(req.payload, req) })
        if (problem) throw new APIError(problem, 400, undefined, true)
        return data
      },
    ],
  },
  fields: [
    { name: 'from', label: 'Old address', type: 'text', required: true, unique: true, index: true, admin: { placeholder: '/old-page', description: 'For every address that begins the same way, end with a star: /post/*' } },
    { name: 'to', label: 'New address', type: 'text', admin: { placeholder: '/new-page', condition: (d) => !d?.gone } },
    row({ name: 'permanent', type: 'checkbox', defaultValue: true }, { name: 'gone', label: 'Removed for good (no new address)', type: 'checkbox' }),
    { name: 'note', type: 'text', access: { read: staffField } },
  ],
}

export const Enquiries: CollectionConfig = {
  slug: 'enquiries',
  labels: { singular: 'Enquiry', plural: 'Enquiries' },
  admin: { useAsTitle: 'name', listSearchableFields: ['name', 'rightName'], group: 'Enquiries', defaultColumns: ['name', 'phone', 'boutique', 'status', 'mail', 'doubt', 'createdAt'], description: 'Consultation requests and piece enquiries sent from the site.', hidden: ({ user }) => (user as { role?: string } | null)?.role === 'contributor',
    components: { beforeListTable: ['@/components/admin/LookLink'], views: { look: { Component: '@/components/admin/Look#Look', path: '/look', exact: true } } } },
  // Customers' names and numbers are for those who answer them. What the customer sent is a record: staff write beside it, not over it.
  access: { read: isEditorOrOwner, create: nobody, update: isEditorOrOwner, delete: isOwner },
  endpoints: [{ path: '/:id/mail', method: 'post', handler: mailNow }, { path: '/look', method: 'post', handler: lookForPerson }],
  hooks: { beforeOperation: [oneAfterTheOther], beforeChange: [tidyMarks], afterDelete: [withItsMails], afterOperation: [noteOpened] },
  fields: [
    { name: 'answer', type: 'ui', admin: { disableListColumn: true, components: { Field: '@/components/admin/Answer#Answer' } } },
    row(sent({ name: 'name', type: 'text', required: true, admin: { components: { Cell: '@/components/admin/RequestCells#Name' } } }), sent({ name: 'phone', type: 'text', required: true, admin: { components: { Cell: '@/components/admin/RequestCells#Phone' } } }), sent({ name: 'email', type: 'email' })),
    sent({ name: 'phoneTyped', label: 'Phone number as it was typed', type: 'text', admin: { condition: (d) => Boolean(d?.phoneTyped), description: 'The number above was made from this, so that it can be dialled from anywhere. If nobody answers there, look here.' } }),
    row(...RIGHT),
    { name: 'doubt', label: 'May not be from a person', type: 'textarea', index: true, access: { update: () => false }, admin: { readOnly: true, condition: (d) => Boolean(d?.doubt), components: { Cell: '@/components/admin/Remark#Remark' }, description: 'The site found something unusual in how this was sent. Nothing is thrown away because of it: please look yourself.' } },
    row({ name: 'boutique', type: 'relationship', relationTo: 'boutiques' }, sent({ name: 'boutiqueChoice', label: 'Boutique asked for', type: 'text' })),
    sent({ name: 'message', type: 'textarea' }),
    row(sent({ name: 'context', label: 'What it is about', type: 'text' }), sent({ name: 'piece', type: 'relationship', relationTo: 'pieces' }), sent({ name: 'page', label: 'Sent from', type: 'text' })),
    { name: 'status', type: 'select', defaultValue: 'new', admin: { position: 'sidebar', components: { Cell: '@/components/admin/RequestCells#Status' } }, options: [{ label: 'New', value: 'new' }, { label: 'In hand', value: 'in-hand' }, { label: 'Done', value: 'done' }] },
    { name: 'assignedTo', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar' } },
    sent({ name: 'mail', label: 'Mail to the boutique', type: 'select', index: true, admin: { position: 'sidebar' }, options: [
      { label: 'On its way', value: 'waiting' }, { label: 'Sent', value: 'sent' }, { label: 'Could not be sent yet', value: 'failed' }, { label: 'Not sent: very many came at once', value: 'many' },
      { label: 'Not sent: it may not be from a person', value: 'doubtful' }, { label: 'Not sent: no mail server or address is set', value: 'off' }, { label: 'Not sent: the mail server did not take it for two days', value: 'given-up' },
      { label: 'Not sent: it was not to be used any more', value: 'marked' },
    ] }),
    sent({ name: 'mailedTo', label: 'Sent to', type: 'text', admin: { position: 'sidebar', condition: (d) => Boolean(d?.mailedTo) } }),
    ...MARKS,
    { name: 'notes', label: 'Notes for staff', type: 'textarea' },
    { name: 'sender', type: 'text', index: true, admin: UNSEEN },
  ],
}

export const AuditLog: CollectionConfig = {
  slug: 'audit-log',
  labels: { singular: 'Line in the record', plural: 'Record of changes' },
  admin: { useAsTitle: 'title', group: 'Settings', defaultColumns: ['at', 'userEmail', 'action', 'area', 'about'], listSearchableFields: ['userEmail', 'action', 'area', 'document'], description: 'Who changed what, who signed in, and who opened a request. It cannot be edited. How long a line stays is set in the site settings, under “Signing in and the record”.' },
  access: { read: isOwner, create: nobody, update: nobody, delete: nobody }, forceSelect: { area: true, document: true, title: true }, hooks: { afterOperation: [nameTheEntries] },
  fields: [
    { name: 'at', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'user', type: 'relationship', relationTo: 'users' }, { name: 'userEmail', type: 'text' },
    { name: 'action', type: 'text' }, { name: 'area', type: 'text' }, { name: 'document', label: 'Number of the entry', type: 'text' },
    // What a line says of its own. For everything else the title is looked up when the line is shown (src/lib/record.ts).
    { name: 'title', type: 'text', admin: UNSEEN }, { name: 'about', label: 'Title', type: 'text', virtual: true },
    // Of what is noted once a day, whose it is and which day.
    { name: 'once', type: 'text', unique: true, hidden: true },
  ],
}

/** Written by the site itself (src/lib/problems.ts). It holds what went wrong and where, and nothing about who was there. */
export const Problems: CollectionConfig = {
  slug: 'problems',
  labels: { singular: 'Fault', plural: 'Faults' },
  admin: { useAsTitle: 'page', group: 'Settings', defaultColumns: ['page', 'times', 'lastAt', 'message'], description: 'What went wrong on the site, noted by the site itself. Show it to whoever looks after the site, and delete it once it is dealt with.', hidden: ({ user }) => (user as { role?: string } | null)?.role !== 'owner' },
  access: { read: isOwner, create: nobody, update: nobody, delete: isOwner },
  fields: [
    { name: 'page', type: 'text' }, { name: 'example', label: 'For example at', type: 'text' }, { name: 'times', label: 'How often', type: 'number' },
    { name: 'firstAt', label: 'First', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } }, { name: 'lastAt', label: 'Last', type: 'date', index: true, admin: { date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'kind', type: 'text' }, { name: 'message', type: 'text' }, { name: 'key', type: 'text', unique: true, admin: UNSEEN },
  ],
}
