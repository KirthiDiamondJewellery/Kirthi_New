import { postgresAdapter } from '@payloadcms/db-postgres'
import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob'
import path from 'path'
import { APIError, buildConfig, type CollectionConfig, type GlobalConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import { roleOf } from './access'
import * as content from './collections/content'
import { Documents, Media } from './collections/Media'
import { Users } from './collections/Users'
import { askAgain, prepared } from './fields'
import { editor } from './fields/editor'
import { houseFields } from './fields/house'
import { Announcements, BannedVocabulary, Facts, GoldRate, Home, Navigation, SiteSettings, Verification } from './globals'
import { auditChange, auditDelete, auditGlobal } from './hooks/audit'
import { withoutTheGone, withoutTheGoneInSettings } from './hooks/gone'
import { listNotCovered, listNotOverNewer, noteSaver, notOverNewer, SAVER, settingsNotOverNewer } from './hooks/olderScreen'
import { revalidateGlobal, revalidateOnChange, revalidateOnDelete } from './hooks/revalidate'
import { nameTheRefused, UNKNOWN, wholeSentence } from './hooks/wholeSentence'
import { mailEnquiry } from './jobs/mailEnquiry'
import { pathOf, PREFIX } from './lib/addresses'
import { noteOn } from './lib/leadsToNote'
import { isLocalDatabase } from './lib/liveDatabase'
import { LIMITS, limitUploads, MB } from './lib/storage'
import { isTimedCall } from './lib/timedCall'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const site = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')

/**
 * Photographs, film and papers are kept in Vercel Blob when its key is set, and in a folder here when it is not.
 * The columns storage needs are in the tables either way, so the tables never depend on a setting.
 */
const storage = {
  enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN), token: process.env.BLOB_READ_WRITE_TOKEN, alwaysInsertFields: true,
  // Large photographs and film go straight from the browser to storage, past the host's request size limit.
  clientUploads: true,
}

/** Every collection and global is audited, and every published change refreshes the public pages. Staff see no technical tab. */
const withHouseRules = (c: CollectionConfig): CollectionConfig => {
  // What is written over hours, by more than one person: nobody's work is lost, by them or by another screen.
  const written = typeof c.versions === 'object' && Boolean(c.versions.drafts), before = c.hooks?.beforeOperation ?? []
  return {
    ...c, fields: houseFields([...c.fields, askAgain, ...(written ? SAVER : []), ...(['faqs', 'journal', 'pages', 'policies', 'boutiques', 'timeline', 'techniques'].includes(c.slug) ? [prepared] : [])]),
    admin: { ...c.admin, hideAPIURL: true, components: { ...c.admin?.components, edit: { ...c.admin?.components?.edit, beforeDocumentControls: [`@/components/admin/KeepWork#${written ? 'KeepWork' : 'StillUnsaved'}`] } } },
    hooks: {
      ...c.hooks,
      // The library notes first what a browser has sent ahead of the form. Refused before that, the file would lie in storage for ever.
      beforeOperation: written ? [notOverNewer, ...before] : [...before, listNotOverNewer],
      afterOperation: [...(c.hooks?.afterOperation ?? []), nameTheRefused],
      beforeValidate: [...(c.hooks?.beforeValidate ?? []), ...(written ? [withoutTheGone] : [])],
      beforeChange: [...(c.hooks?.beforeChange ?? []), written ? noteSaver : listNotCovered],
      afterChange: [...(c.hooks?.afterChange ?? []), auditChange, ...(['audit-log', 'enquiries', 'problems', 'users'].includes(c.slug) ? [] : [revalidateOnChange])],
      afterDelete: [...(c.hooks?.afterDelete ?? []), auditDelete, revalidateOnDelete],
    },
  }
}
const withGlobalRules = (g: GlobalConfig): GlobalConfig => ({ ...g, fields: houseFields([...g.fields, askAgain]), admin: { ...g.admin, hideAPIURL: true, components: { ...g.admin?.components, elements: { ...g.admin?.components?.elements, beforeDocumentControls: ['@/components/admin/KeepWork#StillUnsaved'] } } }, hooks: { ...g.hooks, beforeOperation: [settingsNotOverNewer, ...(g.hooks?.beforeOperation ?? [])], beforeValidate: [...(g.hooks?.beforeValidate ?? []), withoutTheGoneInSettings], afterChange: [...(g.hooks?.afterChange ?? []), auditGlobal, revalidateGlobal] } })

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
      graphics: { Logo: '@/components/admin/Logo#Logo', Icon: '@/components/admin/Logo#Icon' },
      header: ['@/components/admin/WayBack#WayBack', '@/components/admin/MenuShut#MenuShut', '@/components/admin/PanelShut#PanelShut'],
    },
    // See a draft on the real page, at phone, tablet and desktop widths, beside the editor.
    livePreview: {
      url: ({ data, collectionConfig }) => `${site}/preview?path=${encodeURIComponent((collectionConfig && pathOf(collectionConfig.slug, data)) || '/')}`,
      collections: Object.keys(PREFIX),
      globals: ['home'],
      breakpoints: [{ name: 'phone', label: 'Phone', width: 390, height: 844 }, { name: 'tablet', label: 'Tablet', width: 820, height: 1180 }, { name: 'desktop', label: 'Desktop', width: 1440, height: 900 }],
    },
    // Why something was refused, and what to do about it, takes a sentence or two. The admin's own four seconds are too short for that.
    toast: { duration: 15_000 },
    meta: { titleSuffix: ' · Kirthi admin', icons: [{ rel: 'icon', type: 'image/png', url: '/icon.png' }, { rel: 'apple-touch-icon', url: '/apple-icon.png' }] },
  },
  serverURL: process.env.NEXT_PUBLIC_SITE_URL || '',
  // Some of the admin's own sentences leave staff without a next step, or say what is not so.
  i18n: { translations: { en: {
    // Not “by another user”: it may have been the same person at another screen, or the hourly reading of the gold rate.
    general: { documentModified: 'This page has changed', documentOutOfDate: 'It was saved after you opened it here. Load it again, then make your change.', reloadDocument: 'Load it again', sorryNotFound: 'There is nothing at this address, or your account cannot open it. If you need it, ask the owner.' },
    error: { documentNotFound: 'This entry is not here, or your account cannot open it. If the list has a trash, look there.', notAllowedToPerformAction: 'You are not allowed to do this, or you are no longer signed in. Sign in again in another tab, then try here once more.', unknown: UNKNOWN, unspecific: UNKNOWN },
    version: { problemRestoringVersion: 'This version was not restored. If it was to go on the site at once, restore it as a draft instead. When you publish that, you are told what is missing.' },
  } } },
  collections: [
    content.Pieces, content.Collections, content.Journal, content.Faqs, content.Authors, content.BridalStories, content.CaseStudies, content.Testimonials,
    content.Pages, content.Policies, content.Boutiques, content.People, content.Timeline, content.Techniques,
    Media, Documents, content.Enquiries, content.Redirects, Users, content.AuditLog, content.Problems,
  ].map(withHouseRules),
  globals: [Home, GoldRate, Navigation, SiteSettings, Facts, Announcements, BannedVocabulary, Verification].map(withGlobalRules),
  hooks: { afterError: [wholeSentence] },
  // Beside every box for a link stands where it leads just now.
  endpoints: [{ path: '/leads-to', method: 'get', handler: async (req) => {
    if (!roleOf(req)) throw new APIError('Please sign in.', 403, undefined, true)
    return Response.json(await noteOn(req.payload, String(req.query?.link ?? '').slice(0, 2000)), { headers: { 'cache-control': 'no-store' } })
  } }],
  // Nothing uses GraphQL, so it is switched off rather than left as another door.
  graphQL: { disable: true },
  // No page needs more than two steps from one entry to another. The default is ten.
  maxDepth: 3,
  // Scheduled publishing and mails that did not get through are run by a timed call from the host (see vercel.json), which proves itself with a secret.
  jobs: { access: { run: ({ req }) => roleOf(req) === 'owner' || isTimedCall(req.headers) }, tasks: [mailEnquiry] },
  // No request may bring more than the largest film. Each kind of file has its own, smaller limit.
  upload: { limits: { fileSize: LIMITS.film * MB }, abortOnLimit: true, responseOnLimit: `The largest file that can be uploaded has ${LIMITS.film} MB.` },
  editor,
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: postgresAdapter({
    // Few connections per instance: on serverless hosting many instances share one database. Use the host's pooled address.
    // Without an answer in ten seconds the visitor is told so, instead of waiting until the host gives up.
    pool: { connectionString: process.env.DATABASE_URL || '', max: Number(process.env.DATABASE_POOL_MAX || 5), connectionTimeoutMillis: 10_000 },
    push: isLocalDatabase(process.env.DATABASE_URL),
    // The sections of a page are kept together, in one column of its row. As tables of their own they would be more than six
    // hundred, and every visit to a page would have to look into some eighty of them. The first deployment would need more
    // locks at once than a small database has room for, and would fail. What sections point to is looked after by src/hooks/gone.ts.
    blocksAsJSON: true,
    // A mistyped name is an error, not a new and empty database.
    disableCreateDatabase: true,
  }),
  sharp,
  // Database hosts close idle connections. Unless somebody listens, that ends the whole server.
  onInit: (payload) => { (payload.db as unknown as { pool?: { on?: (event: 'error', heard: (e: { code?: string }) => void) => void } }).pool?.on?.('error', (e) => payload.logger.warn({ code: e.code }, 'The database closed a connection that was not in use.')) },
  // Email goes out only when a mail server is configured; without one, notifications are written to the log.
  // The site does not ask the mail server for its health when it starts, because every visitor would wait for the answer. A
  // server that is slow or gone is given up within seconds, and the mail is tried again later.
  ...(process.env.SMTP_HOST ? { email: nodemailerAdapter({ skipVerify: true, defaultFromAddress: process.env.SMTP_FROM || 'website@kirthidiamonds.com', defaultFromName: 'Kirthi Diamond Jewellery website',
    transportOptions: { host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 } }) } : {}),
  plugins: [
    vercelBlobStorage({ ...storage, collections: { media: true } }),
    limitUploads('media'),
    // Certificates and consent forms are kept under names that nobody can guess.
    vercelBlobStorage({ ...storage, collections: { documents: true }, addRandomSuffix: true }),
    limitUploads('papers'),
  ],
})
