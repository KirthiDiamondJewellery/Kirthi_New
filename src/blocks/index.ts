import type { Block, Field, TextareaFieldValidation } from 'payload'
import { textarea } from 'payload/shared'
import { certificateFile, gallery, media, NEEDED, neededEntry, neededMedia } from '@/fields'
import { linkTo } from '@/fields/links'
import { embedProblem, tidyEmbed } from '@/lib/elsewhere'

/** Options every block carries: how wide it sits, its ground, a caption and credit, and a switch to hide it. */
const layoutOptions: Field = {
  type: 'collapsible', label: 'Layout', admin: { initCollapsed: true },
  fields: [
    { type: 'row', fields: [
      { name: 'width', type: 'select', defaultValue: 'text', options: [{ label: 'Text width', value: 'text' }, { label: 'Wide', value: 'wide' }, { label: 'Full bleed', value: 'full' }], admin: { description: 'On a large screen “Wide” gives pictures, films and tables the whole width of the page. “Full bleed” takes pictures and films to the edges of every screen. Leave long text and upright photographs at “Text width”: the text is easier to read there, and the photograph is seen whole.' } },
      { name: 'alignment', type: 'select', defaultValue: 'start', options: [{ label: 'Start', value: 'start' }, { label: 'Centre', value: 'center' }, { label: 'End', value: 'end' }] },
      { name: 'tone', type: 'select', label: 'Background', defaultValue: 'page', options: [{ label: 'Same as the page', value: 'page' }, { label: 'Deep', value: 'deep' }, { label: 'Stone', value: 'stone' }] },
    ] },
    { name: 'caption', type: 'text' },
    { name: 'credit', type: 'text' },
    { name: 'hidden', type: 'checkbox', label: 'Hide this section' },
  ],
}

const block = (slug: string, singular: string, plural: string, fields: Field[]): Block => ({ slug, labels: { singular, plural }, fields: [...fields, layoutOptions] })
const heading: Field = { name: 'heading', type: 'text' }
const text: Field = { name: 'text', type: 'textarea' }
const body: Field = { name: 'body', type: 'richText' }
const steps = (name: string, label: string, description?: string): Field => ({
  name, label, type: 'array', admin: { initCollapsed: true, description },
  fields: [
    { name: 'title', type: 'text', required: true }, { name: 'text', type: 'textarea' }, media('media', 'Image or film'),
    { type: 'row', fields: [{ name: 'moreLabel', type: 'text', label: 'Words of a link beneath the text' }, linkTo('moreLink', { label: 'Where the link leads' })] },
  ],
})
const pick = (name: string, relationTo: string, label: string, day: string, note = ''): Field[] => [
  heading,
  { name: 'mode', label: 'Show', type: 'select', defaultValue: 'manual', admin: { description: `${note}Latest: the newest first, by ${day}. Featured: those ticked as featured, in the order of their list.` }, options: [{ label: 'Chosen by hand', value: 'manual' }, { label: 'Latest', value: 'latest' }, { label: 'Featured', value: 'featured' }] },
  { name, label, type: 'relationship', relationTo: relationTo as never, hasMany: true, admin: { condition: (_, s) => s?.mode === 'manual' } },
  { name: 'limit', label: 'How many at most', type: 'number', defaultValue: 6, min: 1, max: 100, admin: { condition: (_, s) => s?.mode !== 'manual', description: 'Any beyond this number are not shown on this page.' } },
]
/** One of the lists of the house: everything on it, or some of it chosen by hand. */
const listed = (name: string, relationTo: string, label: string, order: string, note: string): Field[] => [
  heading,
  { name: 'mode', label: 'Show', type: 'select', defaultValue: 'all', admin: { description: note }, options: [{ label: `All of them, ${order}`, value: 'all' }, { label: 'Chosen by hand', value: 'manual' }] },
  { name, label, type: 'relationship', relationTo: relationTo as never, hasMany: true, admin: { condition: (_, s) => s?.mode === 'manual' } },
]

export const blocks: Block[] = [
  block('hero', 'Hero', 'Heroes', [{ name: 'kicker', type: 'text' }, { name: 'heading', type: 'text', required: true }, text, media('media', 'Image or film'), { name: 'actionLabel', label: 'Words on the button', type: 'text' }, linkTo('actionLink', { label: 'Where the button leads' })]),
  block('richText', 'Text', 'Text blocks', [body]),
  block('image', 'Image', 'Images', [neededMedia('media', 'Image')]),
  block('imagePair', 'Image pair', 'Image pairs', [neededMedia('first', 'First image'), neededMedia('second', 'Second image')]),
  block('gallery', 'Gallery', 'Galleries', [{ name: 'style', type: 'select', defaultValue: 'grid', options: [{ label: 'Grid', value: 'grid' }, { label: 'Swipe', value: 'swipe' }, { label: 'One beneath the other', value: 'sequence' }] }, gallery('items', 'Images and films')]),
  block('film', 'Film', 'Films', [media('film', 'Film', 'A film from the library: one that was uploaded, or one on YouTube or Vimeo.'), media('poster', 'Poster frame', 'A real frame from the film. Left empty, the one from the media library is used.'), { name: 'loop', type: 'checkbox', label: 'Play silently in a loop', admin: { description: 'A button beneath it stops the film. On a device set to show less movement it waits for that button.' } }]),
  block('imageText', 'Image and text', 'Image and text blocks', [heading, body, media('media', 'Image or film'), { name: 'mediaSide', type: 'select', defaultValue: 'start', options: [{ label: 'Media first', value: 'start' }, { label: 'Text first', value: 'end' }] }]),
  block('pullQuote', 'Pull quote', 'Pull quotes', [{ name: 'quote', type: 'textarea', required: true, admin: { description: 'For a sentence of the house, or one taken out of the text. What a client said belongs under Testimonials and press, where it is ticked that the person has agreed.' } }, { name: 'attribution', type: 'text' }]),
  block('scrollSequence', 'Scroll sequence', 'Scroll sequences', [heading, text, { name: 'numbered', type: 'checkbox', label: 'Number the steps', defaultValue: true, admin: { description: 'Take the tick away when the steps have no order, such as the parts of one piece.' } }, steps('steps', 'Steps', 'For photographs that belong together: the same thing taken again and again from the same place, best with one tripod. When all of them have the same shape, the picture keeps its place while a visitor scrolls, and each step uncovers the next one. Write no more than 55 words for a step: as many fit beneath the picture on a phone. A step without a photograph keeps the one before it. With different shapes, or with a film, every step has its picture beside its words.')]),
  block('processSteps', 'Process steps', 'Process step blocks', [heading, text, steps('steps', 'Steps', 'For a course of things, one after the other, each with a picture of its own or with none. Where the photographs show the same thing again and again, taken from one place, take “Scroll sequence” instead: its picture stays while a visitor reads.')]),
  block('beforeAfter', 'Before and after', 'Before and after blocks', [heading, media('before', 'Before, for example the sketch'), { name: 'beforeLabel', type: 'text' }, media('after', 'After, for example the finished piece'), { name: 'afterLabel', type: 'text' }]),
  block('certificate', 'Certificate panel', 'Certificate panels', [heading, { name: 'laboratory', type: 'select', options: ['GIA', 'IGI', 'Other'] }, { name: 'number', type: 'text' }, certificateFile('file'), media('image', 'Image of the certificate'), text]),
  block('specTable', 'Specification table', 'Specification tables', [heading, { name: 'rows', type: 'array', fields: [{ type: 'row', fields: [{ name: 'label', type: 'text', required: true }, { name: 'value', type: 'text', required: true }] }] }]),
  block('comparisonTable', 'Comparison table', 'Comparison tables', [heading, { name: 'corner', label: 'Heading of the first column', type: 'text' }, { name: 'columns', type: 'array', minRows: 1, maxRows: 4, fields: [{ name: 'label', type: 'text', required: true }] }, { name: 'rows', type: 'array', fields: [{ name: 'label', type: 'text', required: true }, { name: 'cells', type: 'array', fields: [{ name: 'value', type: 'text' }] }] }]),
  block('pieceSelection', 'Selection of pieces', 'Selections of pieces', pick('pieces', 'pieces', 'Pieces', 'the day they were entered')),
  block('journalSelection', 'Selection of articles', 'Selections of articles', pick('articles', 'journal', 'Articles', 'the day they were published')),
  block('bridalSelection', 'Selection of bridal stories', 'Selections of bridal stories', pick('stories', 'bridal-stories', 'Stories', 'the date of the wedding')),
  block('commissionSelection', 'Selection of commissions', 'Selections of commissions', pick('commissions', 'case-studies', 'Commissions', 'the day they were entered', 'Shows custom commissions, each with a picture and its title. A tap opens the commission’s own page. ')),
  block('testimonial', 'Testimonial', 'Testimonials', [{ name: 'testimonial', type: 'relationship', relationTo: 'testimonials', validate: neededEntry, admin: { description: NEEDED } }]),
  block('faqGroup', 'Questions and answers', 'Question groups', [heading, { name: 'faqs', type: 'relationship', relationTo: 'faqs', hasMany: true }]),
  block('people', 'People', 'People blocks', listed('people', 'people', 'People', 'in their order', 'Shows the people of the house: portrait, name, role and a few words. Add or change a person under The house, People.')),
  block('timeline', 'Timeline', 'Timelines', listed('entries', 'timeline', 'Entries', 'in order of year', 'Shows the dates of the house: the year, what happened, and a photograph or film. Write the entries under The house, Timeline.')),
  block('techniques', 'Craft techniques', 'Craft technique blocks', listed('techniques', 'techniques', 'Techniques', 'in their order', 'Shows how the work is done: each technique with its explanation, photographs and film. Write them under The house, Craft techniques.')),
  block('boutiqueCard', 'Boutique card', 'Boutique cards', [{ name: 'boutiques', type: 'relationship', relationTo: 'boutiques', hasMany: true, admin: { description: 'Leave empty to show every boutique.' } }]),
  block('map', 'Map', 'Maps', [{ name: 'boutique', type: 'relationship', relationTo: 'boutiques' }]),
  block('callToAction', 'Call to action', 'Calls to action', [heading, text, { name: 'action', type: 'select', defaultValue: 'consultation', options: [{ label: 'Request a consultation', value: 'consultation' }, { label: 'WhatsApp', value: 'whatsapp' }, { label: 'Call', value: 'call' }, { label: 'Directions', value: 'directions' }, { label: 'A link', value: 'link' }], admin: { description: 'With WhatsApp, Call and Directions the site makes a button for each boutique and writes the words itself.' } }, { name: 'label', label: 'Words on the button', type: 'text', admin: { condition: (_, s) => ['consultation', 'link'].includes(s?.action), description: 'Empty: the words set for it under Navigation, or “Read more” for a link.' } }, linkTo('link', { condition: (_, s) => s?.action === 'link' }), { name: 'context', type: 'text', admin: { condition: (_, s) => s?.action === 'consultation', description: 'Sent with the request so the boutique knows what it is about.' } }]),
  block('enquiryForm', 'Enquiry form', 'Enquiry forms', [heading, text, { name: 'context', type: 'text' }]),
  block('facts', 'Lead times and pricing', 'Lead time and pricing blocks', [heading, { name: 'show', type: 'select', hasMany: true, defaultValue: ['leadTimes', 'pricing'], options: [{ label: 'Lead times', value: 'leadTimes' }, { label: 'How a piece is priced', value: 'pricing' }], admin: { description: 'The figures come from Facts, so they read the same on every page.' } }]),
  block('embed', 'Embed', 'Embeds', [
    { name: 'url', label: 'Address', type: 'textarea', required: true, hooks: { beforeValidate: [({ value }) => tidyEmbed(value)] }, validate: ((v: string | null | undefined, o: unknown) => (v?.trim() ? embedProblem(v) : textarea(v, o as never))) as TextareaFieldValidation, admin: { description: 'A film on YouTube or Vimeo, or a map of Google. Nothing else can be shown here. Of a film paste the address, of a map the HTML that Google gives under Share, Embed a map. A film of the house is better kept in the library: then it can be used everywhere.', rows: 2 } },
    { name: 'title', type: 'text', required: true, admin: { description: 'What it is, for someone who cannot see it.' } },
    { ...neededMedia('picture', 'Picture shown before the tap'), admin: { description: 'Needed: this cannot be published without it. Nothing is asked of the other website before a visitor taps on it.' } } as Field,
  ]),
  block('spacer', 'Spacer', 'Spacers', [{ name: 'size', type: 'select', defaultValue: 'm', options: [{ label: 'Small', value: 's' }, { label: 'Medium', value: 'm' }, { label: 'Large', value: 'l' }] }]),
  block('divider', 'Divider', 'Dividers', []),
]

export const layout = (description = 'Add, reorder or hide the parts of this page.'): Field => ({ name: 'layout', label: 'Content', type: 'blocks', labels: { singular: 'section', plural: 'sections' }, blocks, admin: { description, initCollapsed: true } })
