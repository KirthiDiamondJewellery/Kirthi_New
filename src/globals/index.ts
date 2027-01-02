import type { DateFieldValidation, Field, GlobalConfig } from 'payload'
import { date } from 'payload/shared'
import { isEditorOrOwner, isOwner, isStaff } from '@/access'
import { layout } from '@/blocks'
import { media, seoTab } from '@/fields'
import { orSay } from '@/fields/kinds'
import { linkTo, webLink } from '@/fields/links'
import { guardRate } from '@/hooks/goldRate'
import { indexNowHome } from '@/hooks/indexNow'
import { globalPublishRules, globalRestoreRules } from '@/hooks/publishRules'
import { DEFAULT_WORDS } from '@/lib/bannedVocabulary'
import { numberProblem, phoneProblem } from '@/lib/contact'
import { far, KEEP_DAYS, ratesFrom22 } from '@/lib/goldRate'
import { backwards } from '@/lib/notices'
import { TERMS } from '@/lib/orders/texts'
import { wholeMonths } from '@/lib/record'
import { noteWhoIsAsked } from '@/lib/secondStep'
import { ON_THE_WAY, WORDS } from '@/lib/standardWords'

const row = (...fields: Field[]): Field => ({ type: 'row', fields })
const link = (extra: Field[] = []): Field[] => [row({ name: 'label', type: 'text', required: true }, linkTo('link', { required: true })), ...extra]
/** The invitation with which a page of one kind ends. */
const ending = (name: string, label: string, title: string, text?: string, button?: string): Field => ({ name, label, type: 'group', fields: [
  row({ name: 'title', type: 'text', defaultValue: title }, { name: 'button', label: 'Words on the button', type: 'text', defaultValue: button, admin: { description: 'Empty: the primary action label above.' } }),
  { name: 'text', type: 'text', defaultValue: text },
] })
/** What a page says that stands in for one that is not there. */
const said = (name: keyof typeof WORDS, label: string): Field => ({ name, label, type: 'group', fields: [{ name: 'title', type: 'text', defaultValue: WORDS[name].title }, { name: 'text', type: 'text', defaultValue: WORDS[name].text }] })
/** A date that is none is refused as everywhere. A last day before the first would leave the notice without any. */
const notBackwards: DateFieldValidation = (value, options) => {
  const fine = date(value, options)
  return fine === true && backwards((options.siblingData as { from?: string }).from, value) ? 'The last day is before the first. Choose the same day or a later one.' : fine
}
const STILL = { filterOptions: { mimeType: { contains: 'image/' } } } as Partial<Field>
const editable = { read: isStaff, update: isEditorOrOwner }
/** Where a fact goes that staff could take for something visitors see. */
const TOLD = 'Not on a page: told to search engines and AI assistants.', TOLD_TO_AI = 'Not on a page: told to AI assistants.'
const IN_SECTION = 'Shown wherever a page has the section “Lead times and pricing”, and told to AI assistants.'

/** The parts of the house, listed on the home page and in the menu. They are the seven parts of the necklace, once the house has a photograph of one. */
export const NECKLACE_PARTS = [
  { part: 'boutique', label: 'The Boutique', link: '/shop', caption: 'Finished pieces, with their prices.' },
  { part: 'custom', label: 'Custom Jewellery', link: '/bespoke', caption: 'Jewellery designed with you, and made for you alone.' },
  { part: 'brides', label: 'Kirthi Brides', link: '/brides', caption: 'Bridal jewellery, and when to begin.' },
  { part: 'methodology', label: 'Our Methodology', link: '/methodology', caption: 'How a piece is made, from the stone to the polish.' },
  { part: 'heritage', label: 'The Heritage', link: '/heritage', caption: 'A family in diamonds since 1975.' },
  { part: 'maison', label: 'The Maison', link: '/maison', caption: 'Two front doors, and what happens behind them.' },
  { part: 'journal', label: 'The Journal', link: '/journal', caption: 'Writing on diamonds, certificates and craft.' },
]

export const Home: GlobalConfig = {
  slug: 'home', label: 'Home page', admin: { group: 'Pages', description: 'Changes here go live when saved. Earlier versions are kept and can be restored.' }, access: editable, versions: { max: 50 }, hooks: { beforeOperation: [globalRestoreRules], beforeChange: [globalPublishRules], afterChange: [indexNowHome] },
  fields: [{ type: 'tabs', tabs: [
    { label: 'First screen', description: 'The site shows the headline, the line below it and the parts that have a page. The picture, the drawing, the invitation to choose, which part of the necklace each one is, and the positions are not used yet: they wait for the home page with the necklace.', fields: [
      { name: 'kicker', type: 'text', defaultValue: 'A bespoke diamond jewellery house in Kochi and Calicut, established in 2006.' },
      { name: 'headline', type: 'text', required: true, defaultValue: 'Celebrated craftsmanship.' },
      media('signaturePiece', 'The piece shown on the home page', 'A real photograph of one piece on a plain ground. Not shown yet.'),
      media('signatureDrawing', 'The drawing of that piece'),
      row({ name: 'promptTitle', type: 'text', defaultValue: 'Choose a part of the necklace.' }, { name: 'promptText', type: 'text', defaultValue: 'Each one opens a different part of the house.' }),
      { name: 'parts', label: 'Parts of the piece', type: 'array', defaultValue: NECKLACE_PARTS, admin: { description: 'Each part opens a page. Change the names, captions and order here.', initCollapsed: true },
        fields: [row({ name: 'part', type: 'select', required: true, options: NECKLACE_PARTS.map((p) => p.part) }, { name: 'label', type: 'text', required: true }, linkTo('link', { required: true })), { name: 'caption', type: 'text' }, row({ name: 'x', label: 'Position across (%)', type: 'number', min: 0, max: 100 }, { name: 'y', label: 'Position down (%)', type: 'number', min: 0, max: 100 })] },
    ] },
    { label: 'Sections', fields: [layout('What stands below the parts of the house. Add, reorder or hide sections.')] },
    seoTab,
  ] }],
}

export const Navigation: GlobalConfig = {
  slug: 'navigation', admin: { group: 'Settings' }, access: editable, hooks: { beforeChange: [globalPublishRules] },
  fields: [
    { name: 'menu', label: 'Menu', type: 'array', admin: { description: 'The main menu, in order.' }, defaultValue: NECKLACE_PARTS.map(({ label, link }) => ({ label, link })),
      fields: link([{ name: 'description', type: 'text' }, media('featuredMedia', 'Picture', 'Shown on a wide screen only, beside the menu, while somebody is on this entry. An upright photograph suits it best.', STILL), { name: 'children', label: 'Links beneath it', type: 'array', admin: { description: 'They stand in small letters beneath the entry, in this order.' }, fields: link() }]) },
    { name: 'footer', label: 'Footer links', type: 'array', defaultValue: [{ label: 'Contact', link: '/contact' }], fields: link() },
    row({ name: 'primaryActionLabel', type: 'text', defaultValue: 'Request a consultation' }, { name: 'homeLabel', type: 'text', defaultValue: 'Home' }, { name: 'backHomeLabel', type: 'text', defaultValue: 'Back to the home page' }),
    { type: 'collapsible', label: 'How a page ends', admin: { description: 'The invitation at the foot of a story, a commission and a boutique. The button is always there.' }, fields: [
      ending('endOfStory', 'A bridal story', 'Start with a conversation.', 'The ceremony, the tradition, what will be worn with it.', 'Request a bridal consultation'),
      ending('endOfCommission', 'A custom commission', 'Start with a conversation.', 'Bring a sketch, a photograph, an old piece, or only an idea.'),
      ending('endOfBoutique', 'A boutique', 'Visit, or ask first.'),
    ] },
    { type: 'collapsible', label: 'When an address has no page', admin: { initCollapsed: true, description: 'What somebody reads who follows an old or a mistyped address. Three ways on stand beneath it. An empty box means the words the site began with. When the site itself has a fault, it uses words of its own, because then nothing can be read from here.' }, fields: [
      said('notHere', 'There is no such page'), said('takenDown', 'The page was taken down for good'),
    ] },
    { type: 'collapsible', label: 'While a page is on its way', admin: { initCollapsed: true, description: 'What somebody reads on a slow line, at the foot of the screen, after tapping a link. Most pages come at once, and then none of it is seen. An empty box means the words the site began with.' }, fields: [
      { name: 'onTheWay', label: false, type: 'group', fields: [
        { name: 'soon', label: 'After one second', type: 'text', defaultValue: ON_THE_WAY.soon, maxLength: 60 },
        row({ name: 'late', label: 'After ten seconds', type: 'text', defaultValue: ON_THE_WAY.late, maxLength: 60 }, { name: 'open', label: 'Words of the link to the page', type: 'text', defaultValue: ON_THE_WAY.open, maxLength: 60 }),
      ] },
    ] },
  ],
}

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings', label: 'Site settings', admin: { group: 'Settings' }, access: { read: isStaff, update: isOwner }, hooks: { beforeChange: [globalPublishRules], afterChange: [noteWhoIsAsked] },
  fields: [{ type: 'tabs', tabs: [
    { label: 'The house', fields: [
      row({ name: 'name', type: 'text', required: true, defaultValue: 'Kirthi Diamond Jewellery' }, { name: 'shortName', type: 'text', defaultValue: 'Kirthi', admin: { description: 'Stands in the title of a search result when the full name does not fit, and beneath the icon when somebody keeps the site on the home screen of a phone.' } }),
      media('logo', 'Logo', 'Takes the place of the logo the site was built with: at the top, in the menu, at the foot, on the card that people see when a page is shared, and in what search engines are told. It stands on a dark ground and on a light one, so choose a file with a clear ground that can be seen on both. The small icon in the tab of a browser and on the home screen of a phone stays as it is. It has to be at least 112 pixels wide and 112 high, because search engines take no smaller one.', { filterOptions: { mimeType: { contains: 'image/' }, width: { greater_than_equal: 112 }, height: { greater_than_equal: 112 } }, validate: orSay('Choose a picture that is at least 112 pixels wide and 112 high. Search engines take no smaller logo.') } as Partial<Field>),
      row({ name: 'whatsapp', label: 'WhatsApp number', type: 'text', validate: numberProblem, admin: { description: 'Used only if no boutique has a WhatsApp number of its own.' } }, { name: 'email', type: 'email', defaultValue: 'info@kirthidiamonds.com', admin: { description: 'Receives a request when no boutique was chosen, or when the boutique has no address of its own.' } }),
      { name: 'complaints', label: 'Who answers complaints', type: 'group', admin: { description: 'The person who answers complaints and questions about personal data. Stands at the foot of every mail the site sends, below the name of the house, the boutiques and the email address. Left empty, the line is left out. Once the name, the designation, a telephone number and an email address are entered, the site has a page for complaints. Online buying cannot open without these four.' }, fields: [
        row({ name: 'name', type: 'text' }, { name: 'title', label: 'Designation', type: 'text' }), row({ name: 'phone', label: 'Telephone', type: 'text', validate: phoneProblem }, { name: 'landline', type: 'text', validate: phoneProblem }, { name: 'email', type: 'email' }),
        { name: 'nodalOfficer', type: 'text', admin: { description: 'Only a private limited company has to name one before it sells online.' } },
      ] },
      { name: 'social', label: 'Social links', type: 'array', admin: { description: TOLD }, fields: [row({ name: 'network', type: 'text', required: true, admin: { description: 'What this link is called here in the admin. Visitors do not see it.' } }, webLink('url', { required: true }))] },
    ] },
    { label: 'Search defaults', fields: [
      { name: 'defaultDescription', type: 'textarea' }, media('defaultImage', 'Default sharing image', 'A photograph. It stands behind the name of the house on the card that people see when a page without a picture of its own is shared.', STILL),
      { name: 'aiCrawlers', label: 'AI assistants and answer engines may find and quote the site', type: 'checkbox', defaultValue: true, admin: { description: 'ChatGPT, Claude, Perplexity, Meta AI and others. Turning this off asks their readers to stay away, though ChatGPT and Perplexity may still open a page when a person asks for it. Google, Bing, Copilot and Siri read the site as ordinary search engines do and are not affected.' } },
      { name: 'aiTraining', label: 'AI companies may use the site to train their models', type: 'checkbox', defaultValue: true, admin: { description: 'Separate from the setting above. Turning this off does not remove the site from search, nor from the answers of ChatGPT, Claude and Perplexity. Google then no longer looks the site up for answers in its Gemini app.' } },
    ] },
    { label: 'Search engines', fields: [row({ name: 'googleVerification', type: 'text' }, { name: 'bingVerification', type: 'text' })] },
    { label: 'Signing in and the record', fields: [
      { name: 'secondStep', label: 'Ask for a second step', type: 'select', required: true, defaultValue: 'nobody', options: [{ label: 'Nobody', value: 'nobody' }, { label: 'The owner', value: 'owner' }, { label: 'Everybody', value: 'everybody' }], admin: { isClearable: false, description: 'After the password, the site then asks for a code from an app on the phone. So a password that somebody has found out opens nothing. It is set up at the next sign-in, which takes about two minutes. Nobody is signed out by a change here. So leave this page open and sign in once on your phone: if something is in the way, you can still choose “Nobody”. “The owner” means everybody whose role is Owner. As soon as somebody is no longer asked, what they have set up is forgotten. If a phone is lost, an owner takes the second step off that person’s account, under Users.' } },
      { name: 'recordMonths', label: 'Months the record of changes is kept', type: 'number', min: 12, max: 120, validate: wholeMonths, admin: { step: 1, description: 'Older lines are deleted every night. Empty: they stay for good. It cannot be fewer than 12, because the rules on personal data ask for a year, nor more than 120.' } },
    ] },
  ] }],
}

export const Facts: GlobalConfig = {
  slug: 'facts', admin: { group: 'Settings', description: 'Stated once here, and the same wherever the site uses them.' }, access: editable, hooks: { beforeChange: [globalPublishRules] },
  fields: [
    row({ name: 'foundedYear', type: 'text', defaultValue: '2006', admin: { description: TOLD } }, { name: 'familyTradeYear', label: 'Family in the diamond trade since', type: 'text', defaultValue: '1975', admin: { description: TOLD_TO_AI } }),
    { name: 'leadTimes', type: 'array', admin: { description: IN_SECTION }, defaultValue: [{ item: 'Solitaires', duration: '2 weeks' }, { item: 'Engagement rings', duration: '2 weeks' }, { item: 'Bridal sets', duration: '2 to 4 weeks', condition: 'once the design is finalised' }],
      fields: [row({ name: 'item', label: 'What it applies to', type: 'text', required: true }, { name: 'duration', type: 'text', required: true }, { name: 'condition', type: 'text' })] },
    { name: 'pricingBasis', label: 'How a piece is priced', type: 'textarea', defaultValue: 'The certified diamonds and the weight of gold, plus making charges.', admin: { description: IN_SECTION } },
    row({ name: 'gstPercent', label: 'GST on jewellery (%)', type: 'number', defaultValue: 3, min: 0, max: 28, admin: { description: 'Added to every price. Left empty, 3% is added. Confirm the rate with your accountant.' } }, { name: 'idThreshold', label: 'PAN needed when an order is more than (Rs)', type: 'number', defaultValue: 200000, admin: { description: 'Whoever buys a piece that costs more is asked for the PAN.' } }),
    { name: 'history', label: 'The house, in a sentence', type: 'textarea', defaultValue: 'Dealing in diamonds since 1975, first as diamond cutters, and in jewellery since 2006.', admin: { description: TOLD_TO_AI } },
    { name: 'answerTime', label: 'When a request is answered', type: 'text', admin: { description: 'One sentence for somebody who has just sent a request, for example: The boutique answers by the next working day. Left empty, they read that the request has arrived and that they can call.' } },
    { name: 'orderTerms', label: 'Terms for ready pieces', type: 'textarea', defaultValue: TERMS.ready, admin: { rows: 8, description: 'Stands beside the price of a ready piece while it can be bought online. Confirm the wording with your accountant.' } },
    { name: 'madeToOrderTerms', label: 'Terms for pieces made to order', type: 'textarea', defaultValue: TERMS.made, admin: { rows: 8, description: 'Stands there instead when the piece is made to order. Confirm the wording with your accountant.' } },
    row({ name: 'certification', label: 'Certification statement', type: 'textarea', admin: { description: 'Shown below the certificate of a piece, and told to AI assistants.' } }, { name: 'hallmark', label: 'Hallmark statement', type: 'textarea', admin: { description: TOLD_TO_AI } }),
  ],
}

export const Announcements: GlobalConfig = {
  slug: 'announcements', admin: { group: 'Settings', description: 'One line above the header of every page, for what visitors have to know now. For example: Both boutiques are closed on 14 April for Vishu. AI assistants are told it too. Only one is shown at a time: the first in this list whose days include today. It is no place for offers.' }, access: editable, hooks: { beforeChange: [globalPublishRules] },
  fields: [{ name: 'items', label: 'Notices', type: 'array', labels: { singular: 'Notice', plural: 'Notices' }, admin: { components: { RowLabel: '@/components/admin/NoticeRow#NoticeRow' } }, fields: [
    { name: 'text', type: 'text', required: true, maxLength: 90, admin: { description: 'At most 90 characters. On a phone that is two lines.' } },
    linkTo('link', { label: 'Where it leads' }),
    row({ name: 'from', label: 'First day', type: 'date', admin: { description: 'Empty: at once.' } }, { name: 'until', label: 'Last day', type: 'date', validate: notBackwards, admin: { description: 'After this day it goes by itself. Empty: it stays until you take it away.' } }),
    { name: 'hidden', type: 'checkbox', label: 'Hide this notice' },
  ] }],
}

export const BannedVocabulary: GlobalConfig = {
  slug: 'banned-vocabulary', label: 'Banned vocabulary', admin: { group: 'Settings', description: 'Words the house never uses. Anything containing one cannot be published. If you empty the list, the words it began with still count.' }, access: { read: isStaff, update: isOwner },
  fields: [{ name: 'inUse', type: 'ui', admin: { components: { Field: '@/components/admin/WordsInUse#WordsInUse' } } }, { name: 'terms', type: 'array', defaultValue: DEFAULT_WORDS, fields: [row({ name: 'term', type: 'text', required: true }, { name: 'useInstead', type: 'text', admin: { description: 'Proposed to whoever is refused. Nothing is changed by itself.' } })] }],
}

const hidden = { admin: { hidden: true } }

/** The result of the last full check of the live site, written by the nightly run and shown on the dashboard. */
export const Verification: GlobalConfig = {
  slug: 'verification', label: 'Last check of the site', admin: { group: 'Settings', description: 'Once the site is live, a program opens every page of it each night and looks for faults: a page or a link that is gone, a photograph that does not open, a word the house does not use, a page that is slow or cannot be read. What it found last stands here.' }, access: { read: isStaff, update: isOwner },
  fields: [
    row({ name: 'checkedAt', label: 'Checked on', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } }, { name: 'target', label: 'Address that was checked', type: 'text', admin: { readOnly: true } }),
    row({ name: 'passed', label: 'Checks passed', type: 'number', admin: { readOnly: true } }, { name: 'failed', label: 'Checks failed', type: 'number', admin: { readOnly: true } }, { name: 'waiting', label: 'Checks that wait for something', type: 'number', admin: { readOnly: true } }),
    { name: 'unfinished', label: 'The check stopped before the end', type: 'checkbox', admin: { readOnly: true, condition: (d) => Boolean(d?.unfinished) } },
    { name: 'found', label: 'What it found', type: 'textarea', admin: { readOnly: true, rows: 10, condition: (d) => Boolean(d?.found) } },
    { name: 'reportUrl', label: 'The whole report', type: 'text', admin: { readOnly: true, description: 'It lies at GitHub, for whoever looks after the site.', condition: (d) => Boolean(d?.reportUrl) } },
    row({ name: 'mailTo', label: 'Send the result to', type: 'email', admin: { description: 'A mail goes out when something new fails, when the check stopped before its end, again after a week, and when all is right again. Empty: the address in the site settings.' } }, { name: 'everyNight', label: 'Send it every night, also when nothing failed', type: 'checkbox' }),
    { name: 'told', type: 'text', ...hidden },
  ],
}

/**
 * The day's gold rate. Read from the source each hour of the working day and applied by itself, unless it
 * cannot be read or has moved more than 3% in one step: then prices hold and the owner is asked to confirm.
 * A rate that is not renewed stops making prices after a few days.
 */
export const GoldRate: GlobalConfig = {
  slug: 'gold-rate', label: 'Gold rate', admin: { group: 'The Boutique', description: 'Every piece without a fixed price is priced from this rate. It is read from keralagold.com during the day. If a reading looks wrong, prices hold at the last good rate until you confirm, though no longer than the days set below. After that these pieces show “Price on request”.' },
  access: { read: isStaff, update: isEditorOrOwner },
  fields: [
    // First of all, because whoever opens the page then has come for this.
    { type: 'collapsible', label: 'A reading waiting for you', admin: { description: 'Shown when a reading was held back. Tick “Use this rate” and save to apply it, or leave it and enter the right rate below.', condition: (d) => Boolean(d?.heldRate22) }, fields: [
      row({ name: 'heldRate22', label: 'Held 22kt rate (Rs)', type: 'number', admin: { readOnly: true } }, { name: 'heldDate', label: 'Read for', type: 'date', admin: { readOnly: true } }),
      { name: 'heldReason', label: 'Why it waits', type: 'textarea', admin: { readOnly: true } },
      { name: 'applyHeld', label: 'Use this rate', type: 'checkbox' },
    ] },
    row({ name: 'rate22', label: '22kt, per gram (Rs)', type: 'number', min: 0 }, { name: 'rate18', label: '18kt, per gram (Rs)', type: 'number', min: 0, admin: { description: 'Worked out from the 22kt rate by purity (750 parts in 1000 against 916). To type your own, tick “Use my own 18kt figure”.' } }, { name: 'rate24', label: '24kt, per gram (Rs)', type: 'number', min: 0, admin: { readOnly: true } }),
    { name: 'sure', label: 'This rate is right', type: 'checkbox', admin: { description: 'Asked for when the 22kt rate is more than 3% away from the last one, because every piece is repriced at once.', condition: (d) => Boolean(d?.seen22 && d?.rate22 && far(d.seen22, d.rate22)) } },
    { name: 'sure18', label: 'My 18kt figure is right', type: 'checkbox', admin: { description: 'Asked for when your own figure is more than 3% away from the one worked out from the 22kt rate, or was entered when gold cost something else.', condition: (d) => Boolean(d?.own18 && d?.rate18 && d?.rate22 && (far(ratesFrom22(d.rate22).rate18, d.rate18) || (d?.own18For && far(d.own18For, d.rate22)))) } },
    row({ name: 'rateDate', label: 'Rate for', type: 'date' }, { name: 'session', type: 'text', admin: { readOnly: true } }, { name: 'readAt', label: 'Last read', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } }),
    { name: 'automatic', label: 'Read the rate automatically', type: 'checkbox', defaultValue: true, admin: { description: 'A rate you type stays until the source gives a new one. Turn this off to enter the rate by hand, every day: type it also when it has not changed, and save.' } },
    { name: 'own18', label: 'Use my own 18kt figure', type: 'checkbox', admin: { description: 'When ticked, the 18kt rate above is kept as typed and not worked out again. When the 22kt rate has moved more than 3% since then, the first screen says so.' } },
    row({ name: 'keepDays', label: 'Days a rate may be used', type: 'number', min: 0, max: 30, defaultValue: KEEP_DAYS, admin: { description: 'If no newer rate is read or typed for longer than this, pieces priced by the gold rate show “Price on request”.' } },
      { name: 'warnTo', label: 'Send warnings to', type: 'email', admin: { description: 'When a reading waits for your yes, when a day passes without one, on the last day of a rate you keep by hand, when your own 18kt figure has grown old, and when prices are no longer shown. Empty: the address in the site settings.' } }),
    { name: 'problem', label: 'Last problem reading the rate', type: 'textarea', admin: { readOnly: true } },
    // The time of day of a held reading, the rate as it stood when this page was opened, the last thing the house was told,
    // the reading a person has answered with another figure, and the 22kt rate for which the own 18kt figure was entered.
    { name: 'heldSession', type: 'text', ...hidden }, { name: 'seen22', type: 'number', ...hidden }, { name: 'warned', type: 'text', ...hidden }, { name: 'overruled', type: 'text', ...hidden }, { name: 'own18For', type: 'number', ...hidden },
  ],
  hooks: { beforeChange: [guardRate] },
}
