import { postgresAdapter } from '@payloadcms/db-postgres'
import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob'
import path from 'path'
import { APIError, buildConfig, type CollectionConfig, defaultLoggerOptions, type GlobalConfig, JWTAuthentication, type SanitizedConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import { roleOf } from './access'
import * as content from './collections/content'
import { Documents, Leftovers, Media } from './collections/Media'
import { SecondSteps } from './collections/SecondSteps'
import { Complaints, OrderEvents, Orders } from './collections/shop'
import { Users } from './collections/Users'
import { prepared } from './fields'
import { editor } from './fields/editor'
import { houseFields } from './fields/house'
import { Announcements, BannedVocabulary, Facts, GoldRate, Home, Navigation, SiteSettings, Verification } from './globals'
import { Selling } from './globals/selling'
import { auditChange, auditDelete, auditGlobal } from './hooks/audit'
import { withoutTheGone, withoutTheGoneInSettings } from './hooks/gone'
import { listNotCovered, listNotOverNewer, noteSaver, notOverNewer, SAVER, settingsNotOverNewer } from './hooks/olderScreen'
import { revalidateGlobal, revalidateOnChange, revalidateOnDelete } from './hooks/revalidate'
import { nameTheRefused, UNKNOWN, wholeSentence } from './hooks/wholeSentence'
import { mailEnquiry, mailHeldBack } from './jobs/mailEnquiry'
import { pathOf, PREFIX } from './lib/addresses'
import { AT_WORK, lookAfter, pool, staysUp } from './lib/database'
import { forTheLog, guarded, sayWhatFailed, withoutNames } from './lib/failed'
import { LIMITS, MB } from './lib/fileKinds'
import { closedStore, papersStorage } from './lib/closedStore'
import { noteCheck } from './lib/lastCheck'
import { noteOn } from './lib/leadsToNote'
import { keepTrack } from './lib/leftovers'
import { isLocalDatabase } from './lib/liveDatabase'
import { onlyOurStore } from './lib/liveStore'
import { mailServer } from './lib/mailServer'
import { orderRules } from './lib/orders/tableRules'
import { forgotten } from './lib/ownerLink'
import { siteOrigin } from './lib/site'
import { fileAddress, limitUploads } from './lib/storage'
import { isTimedCall, queueRoute } from './lib/timedCall'

const dirname = path.dirname(fileURLToPath(import.meta.url))

/**
 * Photographs, film and papers are kept in Vercel Blob when its key is set, and in a folder here when it is not.
 * The columns storage needs are in the tables either way, so the tables never depend on a setting.
 */
const storage = {
  enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN), token: process.env.BLOB_READ_WRITE_TOKEN, alwaysInsertFields: true,
  // Large photographs and film go straight from the browser to storage, past the host's request size limit.
  clientUploads: true,
}

/** An order has a trail of its own, and a page changes with it only when the step says so (`Deps.refresh`). */
const OWN_TRAIL = ['orders', 'order-events'], NO_PAGE = ['audit-log', 'enquiries', 'problems', 'users', 'complaints', ...OWN_TRAIL]
/** Every collection and global is audited, and every published change refreshes the public pages. Staff see no technical tab. */
const withHouseRules = (c: CollectionConfig): CollectionConfig => {
  // What is written over hours, by more than one person: nobody's work is lost, by them or by another screen.
  const written = typeof c.versions === 'object' && Boolean(c.versions.drafts), before = c.hooks?.beforeOperation ?? []
  return {
    ...c, fields: houseFields([...c.fields, ...(written ? SAVER : []), ...(['faqs', 'journal', 'pages', 'policies', 'boutiques', 'timeline', 'techniques'].includes(c.slug) ? [prepared] : [])]),
    admin: { ...c.admin, hideAPIURL: true, components: { ...c.admin?.components, edit: { ...c.admin?.components?.edit, beforeDocumentControls: [`@/components/admin/KeepWork#${written ? 'KeepWork' : 'StillUnsaved'}`] } } },
    hooks: {
      ...c.hooks,
      // The library notes first what a browser has sent ahead of the form. Refused before that, the file would lie in storage for ever.
      beforeOperation: written ? [notOverNewer, ...before] : [...before, listNotOverNewer],
      afterOperation: [...(c.hooks?.afterOperation ?? []), nameTheRefused],
      beforeValidate: [...(c.hooks?.beforeValidate ?? []), ...(written ? [withoutTheGone] : [])],
      beforeChange: [...(c.hooks?.beforeChange ?? []), written ? noteSaver : listNotCovered],
      afterChange: [...(c.hooks?.afterChange ?? []), ...(OWN_TRAIL.includes(c.slug) ? [] : [auditChange]), ...(NO_PAGE.includes(c.slug) ? [] : [revalidateOnChange])],
      afterDelete: [...(c.hooks?.afterDelete ?? []), auditDelete, ...(['complaints', ...OWN_TRAIL].includes(c.slug) ? [] : [revalidateOnDelete])],
    },
  }
}
const withGlobalRules = (g: GlobalConfig): GlobalConfig => ({ ...g, fields: houseFields(g.fields), admin: { ...g.admin, hideAPIURL: true, components: { ...g.admin?.components, elements: { ...g.admin?.components?.elements, beforeDocumentControls: ['@/components/admin/KeepWork#StillUnsaved'] } } }, hooks: { ...g.hooks, beforeOperation: [settingsNotOverNewer, ...(g.hooks?.beforeOperation ?? [])], beforeValidate: [...(g.hooks?.beforeValidate ?? []), withoutTheGoneInSettings], afterChange: [...(g.hooks?.afterChange ?? []), auditGlobal, revalidateGlobal] } })

const withGuardedDoors = (config: SanitizedConfig) => {
  for (const c of [...config.collections, ...config.globals]) if (c.endpoints) c.endpoints = c.endpoints.map(guarded)
  return config
}

export default buildConfig({
  admin: {
    user: Users.slug,
    dateFormat: 'd MMMM yyyy, HH:mm',
    // Whoever plans a publication means the time in India, wherever the phone thinks it is.
    timezones: { supportedTimezones: [{ label: 'India', value: 'Asia/Kolkata' }], defaultTimezone: 'Asia/Kolkata' },
    // The usual picture beside a name is fetched from another company, with a mark that is made from the person's email address.
    avatar: 'default',
    importMap: { baseDir: path.resolve(dirname) },
    components: {
      beforeDashboard: ['@/components/admin/Dashboard#Dashboard'],
      providers: ['@/components/admin/Uploads#Uploads', '@/components/admin/InTurn#InTurn', '@/components/admin/Escape#Escape', '@/components/admin/OnAPhone#OnAPhone', '@/components/admin/Messages#Messages'],
      graphics: { Logo: '@/components/admin/Logo#Logo', Icon: '@/components/admin/Logo#Icon' },
      header: ['@/components/admin/WayBack#WayBack', '@/components/admin/MenuShut#MenuShut'],
      beforeLogin: ['@/components/admin/SecondStep#LeadOn'],
      views: { secondStep: { Component: '@/components/admin/SecondStep#SecondStep', path: '/second-step', exact: true, meta: { title: 'Second step' } } },
    },
    // See a draft on the real page, at phone, tablet and desktop widths, beside the editor.
    livePreview: {
      url: ({ data, collectionConfig }) => `/preview?path=${encodeURIComponent((collectionConfig && pathOf(collectionConfig.slug, data)) || '/')}`,
      collections: Object.keys(PREFIX),
      globals: ['home'],
      breakpoints: [{ name: 'phone', label: 'Phone', width: 390, height: 844 }, { name: 'tablet', label: 'Tablet', width: 820, height: 1180 }, { name: 'desktop', label: 'Desktop', width: 1440, height: 900 }],
    },
    // Why something was refused, and what to do about it, takes a sentence or two. The admin's own four seconds are too short for that.
    // Of several files each refusal is a message of its own. They stand one beneath the other, where only the last could be read.
    toast: { duration: 15_000, expand: true },
    meta: { titleSuffix: ' · Kirthi admin', icons: [{ rel: 'icon', type: 'image/png', url: '/icon.png' }, { rel: 'apple-touch-icon', url: '/apple-icon.png' }] },
  },
  // Payload would tell its makers how this site is built, and how often its admin is opened.
  telemetry: false,
  // The site also answers at the addresses the host gives it, so the admin names none: it speaks to the one it was opened at.
  // A sign-in is taken from the site's own address, and from the one that is asked (src/lib/signIn.ts), and from no other.
  // The list is never empty: that would let in every site there is.
  csrf: [siteOrigin() || 'http://localhost:3000'],
  // Some of the admin's own sentences leave staff without a next step, or say what is not so.
  i18n: { translations: { en: {
    authentication: forgotten(Boolean(process.env.SMTP_HOST)),
    // Not “by another user”: it may have been the same person at another screen, or the hourly reading of the gold rate.
    general: { documentModified: 'This page has changed', documentOutOfDate: 'It was saved after you opened it here. Load it again, then make your change.', reloadDocument: 'Load it again', sorryNotFound: 'There is nothing at this address, or your account cannot open it. If you need it, ask the owner.',
      // The window for several files, the one for several entries of a list, and the lists themselves.
      editAll: 'The same for all', editingLabel_one: 'Change this one', editingLabel_many: 'Change all {{count}} at once', editingLabel_other: 'Change all {{count}} at once', true: 'Yes', false: 'No' },
    upload: { bulkUpload: 'Upload several at once', selectFile: 'Choose from this device', dragAndDrop: 'drag and drop here' },
    fields: {
      selectFieldsToEdit: 'Choose the boxes to fill in for all of them', chooseFromExisting: 'Choose from the library', searchForBlock: 'Search for a section',
      // The window for a link in a running text.
      textToDisplay: 'The words of the link', linkType: 'The link leads to', customURL: 'Any web address', internalLink: 'A page of this site', enterURL: 'Web address', chooseDocumentToLink: 'Which page',
      chooseBetweenCustomTextOrDocument: 'A link to a page of this site stays right when the address of that page changes.',
    },
    error: { documentNotFound: 'This entry is not here, or your account cannot open it. If the list has a trash, look there.', notAllowedToPerformAction: 'You are not allowed to do this, or you are no longer signed in. Sign in again in another tab, then try here once more.', unknown: UNKNOWN, unspecific: UNKNOWN },
    // The list says the same of an entry that was taken down and of one that is on the site with newer changes waiting.
    version: { draftHasPublishedVersion: 'Draft, published before', confirmVersionRestoration: 'Go back to this version?', aboutToRestore: 'It becomes again what it was on {{versionDate}}. If that version was published, it is on the site at once, unless you restore it as a draft.',
      problemRestoringVersion: 'This version was not restored. If it was to go on the site at once, restore it as a draft instead. When you publish that, you are told what is missing.' },
  } } },
  collections: [
    content.Pieces, content.Collections, content.Journal, content.Faqs, content.Authors, content.BridalStories, content.CaseStudies, content.Testimonials,
    content.Pages, content.Policies, content.Boutiques, content.People, content.Timeline, content.Techniques,
    Media, Documents, content.Enquiries, content.Redirects, Users, SecondSteps, content.AuditLog, content.Problems, Leftovers,
    Orders, OrderEvents, Complaints,
  ].map(withHouseRules),
  globals: [Home, GoldRate, Navigation, SiteSettings, Facts, Announcements, BannedVocabulary, Verification, Selling].map(withGlobalRules),
  // Beside every box for a link stands where it leads just now.
  endpoints: [{ path: '/leads-to', method: 'get', handler: async (req) => {
    if (!roleOf(req)) throw new APIError('Please sign in.', 403, undefined, true)
    return Response.json(await noteOn(req.payload, String(req.query?.link ?? '').slice(0, 2000)), { headers: { 'cache-control': 'no-store' } })
  } },
  // The nightly check of the live site says here what it has found (.github/workflows/live.yml).
  { path: '/last-check', method: 'post', handler: async (req) => {
    if (!isTimedCall(req.headers)) throw new APIError('Not allowed.', 401, undefined, true)
    const said = (await req.text?.()) ?? ''
    if (said.length > 50_000) throw new APIError('This is too long for the result of a check.', 413, undefined, true)
    let sent; try { sent = JSON.parse(said) } catch { sent = null }
    return Response.json(await noteCheck(req.payload, sent), { headers: { 'cache-control': 'no-store' } })
  } }],
  // Nothing uses GraphQL, so it is switched off rather than left as another door.
  graphQL: { disable: true },
  // No page needs more than two steps from one entry to another. The default is ten.
  maxDepth: 3,
  // Scheduled publishing and mails that did not get through are run by a timed call from the host (see vercel.json), which proves itself with a secret.
  jobs: {
    access: { run: ({ req }) => roleOf(req) === 'owner' || isTimedCall(req.headers) }, tasks: [mailEnquiry, mailHeldBack],
    jobsCollectionOverrides: ({ defaultJobsCollection: c }) => ({ ...c, endpoints: c.endpoints && c.endpoints.map(queueRoute) }),
  },
  // No request may bring more than the largest film. Each kind of file has its own, smaller limit.
  upload: { limits: { fileSize: LIMITS.film * MB }, abortOnLimit: true, responseOnLimit: `The largest file that can be uploaded has ${LIMITS.film} MB.` },
  editor,
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: staysUp(postgresAdapter({
    // The address of the database is the pooled one of its host.
    pool: pool(),
    push: isLocalDatabase(process.env.DATABASE_URL),
    // The sections of a page are kept together, in one column of its row. As tables of their own they would be more than six
    // hundred, and every visit to a page would have to look into some eighty of them. The first deployment would need more
    // locks at once than a small database has room for, and would fail. What sections point to is looked after by src/hooks/gone.ts.
    blocksAsJSON: true,
    // A mistyped name is an error, not a new and empty database.
    disableCreateDatabase: true,
    afterSchemaInit: [orderRules],
  })),
  sharp,
  // The host keeps what is logged, so it holds no person's words. What a colleague is told on the screen is no fault of the
  // site, and may name a client: it is not logged at all.
  logger: { options: { serializers: { err: forTheLog }, hooks: { streamWrite: withoutNames } }, destination: defaultLoggerOptions },
  loggingLevels: { APIError: false },
  // What failed is put into words first. Then the words are handed over so that the screen shows them whole.
  hooks: { afterError: [sayWhatFailed, wholeSentence] },
  onInit: async (payload) => {
    lookAfter(payload.db.pool)
    // Database hosts close idle connections. Unless somebody listens, that ends the whole server.
    payload.db.pool.on('error', (e: Error & { code?: string }) => payload.logger.warn({ code: e.code }, 'The database closed a connection that was not in use.'))
    // One way to tell who is signed in is enough: src/lib/signIn.ts.
    payload.authStrategies = payload.authStrategies.filter((s) => s.authenticate !== JWTAuthentication)
    if (AT_WORK) await onlyOurStore()
  },
  // Mail goes out only when a mail server is configured. Without one nobody is told by mail, and the admin says so.
  // The site does not ask the mail server for its health when it starts, because every visitor would wait for the answer. A
  // mail that it does not take is tried again later.
  ...(process.env.SMTP_HOST ? { email: nodemailerAdapter({ skipVerify: true, defaultFromAddress: process.env.SMTP_FROM || 'website@kirthidiamonds.com', defaultFromName: 'Kirthi Diamond Jewellery website', transportOptions: mailServer(process.env) }) } : {}),
  plugins: [
    vercelBlobStorage({ ...storage, collections: { media: { generateFileURL: fileAddress } } }),
    limitUploads('media'),
    vercelBlobStorage({ ...storage, ...papersStorage() }),
    limitUploads('papers'),
    closedStore,
    keepTrack,
  ],
}).then(withGuardedDoors)
