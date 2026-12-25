import { HeadingFeature, lexicalEditor, LinkFeature, UploadFeature } from '@payloadcms/richtext-lexical'
import type { Field } from 'payload'
import { PREFIX } from '@/lib/addresses'
import { linkInText } from './links'

/**
 * What staff can do with running text. Headings start at the second level, because the page has its title. A text links
 * to entries that have a page of their own, shows pictures of the media library, and can never hold a paper.
 */
export const editor = lexicalEditor({
  features: ({ defaultFeatures }) => [
    ...defaultFeatures.filter((f) => !['heading', 'link', 'upload', 'relationship', 'checklist', 'inlineCode'].includes(f.key)),
    HeadingFeature({ enabledHeadingSizes: ['h2', 'h3'] }),
    LinkFeature({ enabledCollections: Object.keys(PREFIX) as (keyof typeof PREFIX)[], fields: ({ defaultFields }) => defaultFields.map((f) => ('name' in f && f.name === 'url' ? linkInText(f as Field) : f)) as typeof defaultFields }),
    UploadFeature({ enabledCollections: ['media'] }),
  ],
})
