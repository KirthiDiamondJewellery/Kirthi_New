import type { Field, GlobalConfig } from 'payload'
import { anyone, isEditorOrOwner, isOwner, isStaff } from '@/access'
import { layout } from '@/blocks'
import { media, seoTab } from '@/fields'
import { globalPublishRules } from '@/hooks/publishRules'
import { DEFAULT_BANNED } from '@/lib/bannedVocabulary'

const row = (...fields: Field[]): Field => ({ type: 'row', fields })
const link = (extra: Field[] = []): Field[] => [row({ name: 'label', type: 'text', required: true }, { name: 'link', type: 'text', required: true }), ...extra]
const editable = { read: anyone, update: isEditorOrOwner }

/** The parts of the necklace on the home page. Each opens one part of the house. */
export const NECKLACE_PARTS = [
  { part: 'boutique', label: 'The Boutique', link: '/shop', caption: 'The piece, taken apart. Pieces to buy or enquire about.' },
  { part: 'custom', label: 'Custom Jewellery', link: '/bespoke', caption: 'The piece, half drawn. Designed with you and made for one person.' },
  { part: 'brides', label: 'Kirthi Brides', link: '/brides', caption: 'The piece, worn. Bridal commissions and the families behind them.' },
  { part: 'methodology', label: 'Our Methodology', link: '/methodology', caption: 'The piece as its frame. Five stages, from stone to finished work.' },
  { part: 'heritage', label: 'The Heritage', link: '/heritage', caption: 'The piece in an older light. A family in diamonds since 1975.' },
  { part: 'maison', label: 'The Maison', link: '/maison', caption: 'The links at the clasp. The people behind the work.' },
  { part: 'journal', label: 'The Journal', link: '/journal', caption: 'The piece, annotated. Articles on diamonds and craft.' },
]

export const Home: GlobalConfig = {
  slug: 'home', label: 'Home page', admin: { group: 'Pages', description: 'Changes here go live when saved. Earlier versions are kept and can be restored.' }, access: editable, versions: { max: 50 }, hooks: { beforeChange: [globalPublishRules] },
  fields: [{ type: 'tabs', tabs: [
    { label: 'First screen', fields: [
      { name: 'kicker', type: 'text', defaultValue: 'Bespoke diamond house. Kochi and Calicut. Est. 2006' },
      { name: 'headline', type: 'text', required: true, defaultValue: 'Celebrated craftsmanship.' },
      media('signaturePiece', 'The piece shown on the home page', 'A real photograph of one piece on a plain ground. Until one is uploaded, the first screen shows the headline alone.'),
      media('signatureDrawing', 'The drawing of that piece'),
      row({ name: 'promptTitle', type: 'text', defaultValue: 'Touch a part of the piece.' }, { name: 'promptText', type: 'text', defaultValue: 'Each part of it opens a part of the house.' }),
      { name: 'parts', label: 'Parts of the piece', type: 'array', defaultValue: NECKLACE_PARTS, admin: { description: 'Each part opens a page. Change the names, captions and order here.', initCollapsed: true },
        fields: [row({ name: 'part', type: 'select', required: true, options: NECKLACE_PARTS.map((p) => p.part) }, { name: 'label', type: 'text', required: true }, { name: 'link', type: 'text', required: true }), { name: 'caption', type: 'text' }, row({ name: 'x', label: 'Position across (%)', type: 'number', min: 0, max: 100 }, { name: 'y', label: 'Position down (%)', type: 'number', min: 0, max: 100 })] },
    ] },
    { label: 'Sections', fields: [layout('Everything below the first screen. Add, reorder or hide sections.')] },
    seoTab,
  ] }],
}

export const Navigation: GlobalConfig = {
  slug: 'navigation', admin: { group: 'Settings' }, access: editable, hooks: { beforeChange: [globalPublishRules] },
  fields: [
    { name: 'menu', label: 'Menu', type: 'array', admin: { description: 'The main menu, in order.' }, defaultValue: NECKLACE_PARTS.map(({ label, link }) => ({ label, link })),
      fields: link([{ name: 'description', type: 'text' }, media('featuredMedia', 'Featured image'), { name: 'children', label: 'Links beneath it', type: 'array', fields: link() }]) },
    { name: 'footer', label: 'Footer links', type: 'array', fields: link() },
    row({ name: 'primaryActionLabel', type: 'text', defaultValue: 'Request a consultation' }, { name: 'homeLabel', type: 'text', defaultValue: 'Home' }, { name: 'backHomeLabel', type: 'text', defaultValue: 'Back to the necklace' }),
  ],
}

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings', label: 'Site settings', admin: { group: 'Settings' }, access: { read: anyone, update: isOwner }, hooks: { beforeChange: [globalPublishRules] },
  fields: [{ type: 'tabs', tabs: [
    { label: 'The house', fields: [
      row({ name: 'name', type: 'text', required: true, defaultValue: 'Kirthi Diamond Jewellery' }, { name: 'shortName', type: 'text', defaultValue: 'Kirthi' }),
      media('logo', 'Logo'),
      row({ name: 'whatsapp', label: 'WhatsApp number', type: 'text' }, { name: 'email', type: 'email' }),
      { name: 'social', label: 'Social links', type: 'array', fields: [row({ name: 'network', type: 'text', required: true }, { name: 'url', type: 'text', required: true })] },
    ] },
    { label: 'Search defaults', fields: [
      { name: 'defaultTitle', type: 'text', defaultValue: 'Kirthi Diamond Jewellery' }, { name: 'defaultDescription', type: 'textarea' }, media('defaultImage', 'Default sharing image'),
      { name: 'aiCrawlers', label: 'AI assistants and answer engines may find and quote the site', type: 'checkbox', defaultValue: true, admin: { description: 'ChatGPT, Claude, Perplexity, Gemini, Copilot, Siri, Meta AI and the rest. Turning this off removes the site from their answers. Google, Bing and other ordinary search engines are not affected.' } },
      { name: 'aiTraining', label: 'AI companies may use the site to train their models', type: 'checkbox', defaultValue: true, admin: { description: 'Separate from the setting above. Turning this off does not remove the site from answers.' } },
    ] },
    { label: 'Analytics and verification', fields: [
      row({ name: 'analyticsId', type: 'text' }, { name: 'googleVerification', type: 'text' }, { name: 'bingVerification', type: 'text' }),
      { name: 'allowedEmbedHosts', label: 'Sites that may be embedded', type: 'text', hasMany: true },
    ] },
  ] }],
}

export const Facts: GlobalConfig = {
  slug: 'facts', admin: { group: 'Settings', description: 'Stated once here and shown the same on every page.' }, access: editable, hooks: { beforeChange: [globalPublishRules] },
  fields: [
    row({ name: 'foundedYear', type: 'text', defaultValue: '2006' }, { name: 'familyTradeYear', label: 'Family in the diamond trade since', type: 'text', defaultValue: '1975' }),
    { name: 'leadTimes', type: 'array', defaultValue: [{ item: 'Solitaires', duration: '2 weeks' }, { item: 'Bridal sets', duration: '2 to 4 weeks', condition: 'once the design is finalised' }],
      fields: [row({ name: 'item', label: 'What it applies to', type: 'text', required: true }, { name: 'duration', type: 'text', required: true }, { name: 'condition', type: 'text' })] },
    { name: 'pricingBasis', label: 'How a piece is priced', type: 'textarea', defaultValue: 'The certified diamonds and the weight of gold, plus making charges.' },
    row({ name: 'certification', label: 'Certification statement', type: 'textarea' }, { name: 'hallmark', label: 'Hallmark statement', type: 'textarea' }),
    { name: 'exchangePolicyName', type: 'text' },
  ],
}

export const Announcements: GlobalConfig = {
  slug: 'announcements', admin: { group: 'Settings' }, access: editable, hooks: { beforeChange: [globalPublishRules] },
  fields: [{ name: 'items', type: 'array', fields: [{ name: 'text', type: 'text', required: true }, row({ name: 'link', type: 'text' }, { name: 'from', type: 'date' }, { name: 'until', type: 'date' }), { name: 'hidden', type: 'checkbox' }] }],
}

export const BannedVocabulary: GlobalConfig = {
  slug: 'banned-vocabulary', label: 'Banned vocabulary', admin: { group: 'Settings', description: 'Words the house never uses. Anything containing one cannot be published.' }, access: { read: anyone, update: isOwner },
  fields: [{ name: 'terms', type: 'array', defaultValue: DEFAULT_BANNED.map((term) => ({ term })), fields: [row({ name: 'term', type: 'text', required: true }, { name: 'useInstead', type: 'text' })] }],
}

/** The result of the last full check of the live site, written by the nightly run and shown on the dashboard. */
export const Verification: GlobalConfig = {
  slug: 'verification', label: 'Last check of the site', admin: { group: 'Settings', description: 'Written by the nightly check. Not edited by hand.' }, access: { read: isStaff, update: isOwner },
  fields: [
    { name: 'checkedAt', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
    row({ name: 'passed', type: 'number' }, { name: 'failed', type: 'number' }, { name: 'waiting', type: 'number' }),
    { name: 'reportUrl', type: 'text' },
  ],
}

