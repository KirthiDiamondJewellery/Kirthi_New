import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob'
import path from 'path'
import { buildConfig, type CollectionConfig, type GlobalConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import * as content from './collections/content'
import { Documents, Media } from './collections/Media'
import { Users } from './collections/Users'
import { Announcements, BannedVocabulary, Facts, Home, Navigation, SiteSettings } from './globals'
import { auditChange, auditDelete, auditGlobal } from './hooks/audit'
import { revalidateGlobal, revalidateOnChange, revalidateOnDelete } from './hooks/revalidate'

const dirname = path.dirname(fileURLToPath(import.meta.url))

/** Every collection and global is audited, and every published change refreshes the public pages. */
const withHouseRules = (c: CollectionConfig): CollectionConfig => ({
  ...c,
  hooks: {
    ...c.hooks,
    afterChange: [...(c.hooks?.afterChange ?? []), auditChange, ...(['audit-log', 'enquiries', 'users'].includes(c.slug) ? [] : [revalidateOnChange])],
    afterDelete: [...(c.hooks?.afterDelete ?? []), auditDelete, revalidateOnDelete],
  },
})
const withGlobalRules = (g: GlobalConfig): GlobalConfig => ({ ...g, hooks: { ...g.hooks, afterChange: [...(g.hooks?.afterChange ?? []), auditGlobal, revalidateGlobal] } })

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    meta: { titleSuffix: ' · Kirthi admin', icons: [{ rel: 'icon', type: 'image/png', url: '/icon.png' }, { rel: 'apple-touch-icon', url: '/apple-icon.png' }] },
  },
  serverURL: process.env.NEXT_PUBLIC_SITE_URL || '',
  collections: [
    content.Pieces, content.Collections, content.Journal, content.Faqs, content.Authors, content.BridalStories, content.CaseStudies, content.Testimonials,
    content.Pages, content.Policies, content.Boutiques, content.People, content.Timeline, content.Techniques,
    Media, Documents, content.Enquiries, content.Redirects, Users, content.AuditLog,
  ].map(withHouseRules),
  globals: [Home, Navigation, SiteSettings, Facts, Announcements, BannedVocabulary].map(withGlobalRules),
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: postgresAdapter({ pool: { connectionString: process.env.DATABASE_URL || '' } }),
  sharp,
  plugins: [
    vercelBlobStorage({ enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN), collections: { media: true, documents: true }, token: process.env.BLOB_READ_WRITE_TOKEN }),
  ],
})
