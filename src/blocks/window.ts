import type { Block } from 'payload'

/** The groups in the window where a section is chosen, in the order in which a page is put together, and what stands in each. */
const GROUPS: Record<string, string[]> = {
  Text: ['richText', 'pullQuote', 'specTable', 'comparisonTable'],
  'Pictures and films': ['hero', 'image', 'imagePair', 'gallery', 'film', 'imageText', 'scrollSequence', 'processSteps', 'beforeAfter', 'embed'],
  Lists: ['pieceSelection', 'journalSelection', 'bridalSelection', 'commissionSelection', 'faqGroup'],
  'The house': ['people', 'timeline', 'techniques', 'testimonial', 'certificate', 'facts'],
  Contact: ['boutiqueCard', 'map', 'callToAction', 'enquiryForm'],
  Space: ['spacer', 'divider'],
}
const order = Object.values(GROUPS).flat()

/** Each section with its drawing (scripts/draw-sections.ts), one group after the other. One without a group comes last, and a test says so. */
export const inGroups = (blocks: Block[]): Block[] =>
  blocks
    .map((b) => ({ ...b, admin: { ...b.admin, group: Object.keys(GROUPS).find((g) => GROUPS[g].includes(b.slug)), images: { thumbnail: { url: `/admin/section-${b.slug}.svg`, alt: '' } } } }))
    .sort((a, b) => (order.indexOf(a.slug) + 1 || 99) - (order.indexOf(b.slug) + 1 || 99))
