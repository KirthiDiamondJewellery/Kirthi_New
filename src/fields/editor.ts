import { createServerFeature, HeadingFeature, lexicalEditor, LinkFeature, UploadFeature } from '@payloadcms/richtext-lexical'
import { deepMergeSimple, type Field } from 'payload'
import { PREFIX } from '@/lib/addresses'
import { tidyLinks } from '@/lib/links'
import { linkInText } from './links'

/**
 * Puts the links of a text into one form when it is saved. This is done for the text as a whole: what the editor would do
 * for each link by itself is silently left out whenever the address of the entry is looked up while it is being saved.
 */
const oneForm = createServerFeature({ key: 'oneForm', feature: { hooks: { beforeValidate: [({ value }) => tidyLinks(value)] } } })

/** The list behind "/" in words that everybody knows: nobody looks for a photograph behind "Upload". */
const WORDS = { en: { lexical: {
  upload: { label: 'Picture or film' }, unorderedList: { label: 'List with dots' }, orderedList: { label: 'List with numbers' }, blockquote: { label: 'Quotation' }, horizontalRule: { label: 'Line across the page' },
} } }

/** The list behind "/" is made from the last of these to the first, and on a telephone only its beginning is in sight. A photograph is wanted there more often than a list. */
const LISTS = ['unorderedList', 'orderedList']

const lexical = lexicalEditor({
  // Without these words nobody finds out how a photograph comes into a text. On a phone the editor has no other way to one.
  admin: { placeholder: 'Write here. Type / for a picture, a heading or a list.' },
  features: ({ defaultFeatures }) => [
    ...defaultFeatures.filter((f) => LISTS.includes(f.key)),
    ...defaultFeatures.filter((f) => ![...LISTS, 'heading', 'link', 'upload', 'relationship', 'checklist', 'inlineCode'].includes(f.key)),
    HeadingFeature({ enabledHeadingSizes: ['h2', 'h3'] }),
    LinkFeature({ enabledCollections: Object.keys(PREFIX) as (keyof typeof PREFIX)[], fields: ({ defaultFields }) => defaultFields.map((f) => ('name' in f && f.name === 'url' ? linkInText(f as Field) : f)) as typeof defaultFields }),
    UploadFeature({ enabledCollections: ['media'] }),
    oneForm(),
  ],
})

/**
 * What staff can do with running text. Headings start at the second level, because the page has its title. A text links
 * to entries that have a page of their own, shows pictures of the media library, and can never hold a paper.
 * The editor lays its own words over those of the admin, so ours are laid over the editor's here.
 */
export const editor: typeof lexical = async (args) => { const made = await lexical(args); return { ...made, i18n: deepMergeSimple(made.i18n ?? {}, WORDS) } }
