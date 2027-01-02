import { liesOpen } from './closedStore'
import type { Row } from './eachBox'
import { hasStore } from './stores'

/** How the look for a person speaks of a list, and what of it visitors never see. Only `as` is needed. */
export type Looked = {
  /** What an entry is called in the answer to the person. {title} and {day}, on which it was made, are filled in. Without one of these, one line speaks for all entries of the list. */
  as: string
  /**
   * What it is called when it is their own, and the boxes that show whose it is. Whoever stands only in the others is
   * mentioned in what may well be the entry of somebody else, and does not hear its title: that can be a name.
   */
  yours?: string
  own?: (entry: Row) => string[]
  /** Boxes that the answer names when something is in them, as “with your name and your phone number”. */
  holds?: Record<string, string>
  /** The same for what belongs to an entry and stands on no page, as “With it we keep the signed consent paper”. */
  beside?: Record<string, string>
  /** The boxes with the name of the person whose entry it is, the best first. The answer begins with it, and all of what was typed has to stand in the boxes of `own`. Without such a box a part of it is enough: a title is seldom a whole name. */
  person?: string[]
  /** Boxes that only staff see, `true` for all of them. One whose note says that it is not shown yet does not have to be named. */
  kept?: true | string[]
  /** What the page says of an entry that only staff see when somebody else can open it all the same. */
  note?: (entry: Row) => string | undefined
  /** An entry is about whoever stands in it, or in the boxes of `own` where it has some, and is no mere mention. They hear where everybody can see it, also when their name stands only in what visitors do not see. */
  theirs?: true
  /** Boxes in which nobody has written anything: the site fills them for itself. */
  skip?: string[]
  /** Where visitors read it when it has no page of its own. */
  at?: string
  /** Boxes that stand on a page of their own, and only once the settings have made that page (madePages in src/lib/selling.ts). Before that they are for staff. The first line that fits counts. */
  on?: [boxes: RegExp, address: string][]
}

const YOU = { credentials: 'your qualifications', biography: 'a text about you', portrait: 'your portrait' }
/** A signed paper is best without a name in its title, and then a look does not find it. So the answer names it beside what it belongs to. */
const CONSENT = { 'consent.document': 'the signed consent paper', 'consent.notes': 'our notes about the consent' }
const FILE = ['url', 'thumbnailURL', 'mimeType', 'prefix', '_objectKey']

/**
 * Where “Look for a person” looks: this is the one place that says it. Every box for words of a list that has a line here
 * is searched, in what is on the site, in drafts, in earlier versions and in the trash, and what is found stands on the
 * page in this order. A new list needs one line, and a test fails until it has one.
 */
export const LOOKED_IN: Record<string, Looked> = {
  // Where the right number stands beside it, the one that was sent is somebody else's.
  enquiries: { as: 'a request of {day}', yours: 'your request of {day}', own: ({ rightPhone }) => ['name', 'rightName', 'email', ...(rightPhone ? ['rightPhone'] : ['phone', 'phoneTyped'])], person: ['rightName', 'name'], kept: true, skip: ['doubt', 'sender'],
    holds: { name: 'your name', phone: 'your phone number', email: 'your e-mail address', boutique: 'the boutique it is for', boutiqueChoice: 'the boutique it is for', message: 'your message', piece: 'what it is about', context: 'what it is about', page: 'the page you sent it from', sender: 'a code made from your internet address', doubt: 'a remark about how it was sent', notes: 'our notes about it' } },
  // An order is a hold or a sale in a boutique too. Whoever receives or collects the piece is named in it, and that can be somebody else.
  orders: { as: 'an order of {day}', yours: 'your order of {day}', own: () => ['buyerName', 'buyerEmail', 'buyerPhone', 'phoneClean', 'panName'], person: ['buyerName', 'panName'], kept: true, skip: ['token', 'sender', 'holdsPiece', 'panSealed', 'dobSealed'],
    holds: { buyerName: 'your name', buyerPhone: 'your phone number', buyerEmail: 'your e-mail address', reach: 'when you can be reached', addressLine: 'the address it goes to', ownAddress: 'your own address', recipientName: 'who receives it', otherCollects: 'who may collect it', piece: 'the piece', amount: 'what it cost', wishes: 'the size and your wishes', agreed: 'what we agreed', terms: 'the terms you agreed to',
      panTail: 'your PAN, and your date of birth until the PAN has been checked', paymentId: 'the number of your payment', billNumber: 'the number of your bill', tracking: 'the number of the parcel', refundPaper: 'the paper about your refund', state: 'a line for every step of it and for every e-mail about it' } },
  'order-events': { as: 'lines about what has happened to orders and complaints', kept: true, skip: ['key'] },
  complaints: { as: 'a complaint of {day}', yours: 'your complaint of {day}', own: () => ['name', 'email', 'phone'], person: ['name'], kept: true, skip: ['sender'],
    holds: { name: 'your name', phone: 'your phone number', email: 'your e-mail address', orderNumber: 'the number of your order', text: 'what you told us', answer: 'our answer', state: 'when each e-mail about it has gone out' } },
  'bridal-stories': { as: 'a bridal story', yours: 'the bridal story “{title}”', own: () => ['title', 'slug', 'brideName', 'consent.notes'], theirs: true, holds: { hero: 'its pictures', gallery: 'its pictures', films: 'its pictures' }, beside: CONSENT, kept: ['consent'] },
  'case-studies': { as: 'the story of a commission', yours: 'the story of a commission, “{title}”', own: () => ['title', 'slug', 'consent.notes'], theirs: true, holds: { sketches: 'its pictures', cad: 'its pictures', finished: 'its pictures' }, beside: CONSENT, kept: ['consent'] },
  testimonials: { as: 'a quote about our house', yours: 'what “{title}” has said about our house', own: () => ['source'] },
  people: { as: 'an entry among the people of our house', yours: 'your entry among the people of our house', own: () => ['name'], person: ['name'], holds: { name: 'your name', role: 'your role', ...YOU } },
  authors: { as: 'an entry among the authors of our articles', yours: 'your entry among the authors of our articles', own: () => ['name'], person: ['name'], holds: { name: 'your name', ...YOU } },
  users: { as: 'an account for our website', yours: 'your account for our website and what signing in needs', own: () => ['name', 'email'], person: ['name'], holds: { name: 'your name', email: 'your e-mail address', role: 'your role' }, kept: true, skip: ['salt', 'hash', 'resetPasswordToken', 'sessions', 'usedPasses'] },
  // Whoever took it, holds the rights or approved it is not in it.
  media: { as: 'a photograph or film', yours: 'the photograph or film “{title}”', own: () => ['title', 'filename', 'alt', 'caption', 'peopleShown'], theirs: true, beside: { peopleShown: 'a note of who can be seen in it', location: 'a note of where it was taken', consentPaper: 'the signed consent paper' }, kept: ['peopleShown', 'source', 'aiTool', 'aiNote', 'approvedBy', 'location', 'album', 'tags', 'usageRights'], skip: [...FILE, 'sizes'] },
  documents: { as: 'the paper “{title}”', kept: true, skip: FILE, note: (paper) => (hasStore('documents') && liesOpen(paper) ? 'No page leads to it, but it lies in the open file store: whoever has the exact address of the file can open it.' : undefined) },
  boutiques: { as: 'the page of our boutique “{title}”', kept: ['enquiryEmail'] },
  pages: { as: 'the page “{title}”' },
  policies: { as: 'the page “{title}”' },
  journal: { as: 'the article “{title}”' },
  faqs: { as: 'the answer to the question “{title}”', at: '/llms.txt' },
  pieces: { as: 'the page of the piece “{title}”' },
  collections: { as: 'the page of the collection “{title}”' },
  timeline: { as: '“{title}”, in the history of our house' },
  techniques: { as: '“{title}”, in the description of our work' },
  home: { as: 'our home page', kept: ['promptTitle', 'promptText', 'signatureDrawing'], at: '/' },
  navigation: { as: 'the menu of our website', at: '/' },
  // Whoever answers complaints stands at the foot of every mail besides.
  'site-settings': { as: 'the list of settings of our website', at: '/', on: [[/^complaints\.(name|title)$/, '/complaints'], [/^complaints\./, '/who-you-buy-from']] },
  selling: { as: 'the settings for buying on our website', kept: ['alertsTo', 'paymentNote', 'bankDetails', 'courierName', 'courierContract', 'courierInsurer'], skip: ['mailProvenFor'], on: [[/./, '/who-you-buy-from']] },
  facts: { as: 'the list of facts about our house', at: '/llms.txt' },
  announcements: { as: 'the list of notices on our website', at: '/' },
  redirects: { as: 'an old address of our website', kept: ['note'] },
  'gold-rate': { as: 'the address to which warnings about the gold rate go', kept: true, skip: ['heldSession', 'warned', 'overruled'] },
  verification: { as: 'the settings and the last report of the nightly check of our website', kept: true, skip: ['told'] },
  'banned-vocabulary': { as: 'a word in the list of words we do not use', kept: true },
  // A line holds no name of a client, only the address of whoever did something. What an entry is called is looked up when the owner reads, so it is found in the entry itself.
  'audit-log': { as: 'lines in the record of changes of our website', kept: true, skip: ['about', 'once'] },
  problems: { as: 'a fault that our website has noted', kept: true, skip: ['key'] },
  leftovers: { as: 'the address of a file that waits to be deleted', kept: true },
}

/** Lists in which nobody is looked for, and why. */
export const NOBODY_IN: Record<string, string> = {
  'second-steps': 'What the codes of a phone are looked at with, by the number of an account. All of it is closed or made into sums, so nobody can read it.',
  'payload-jobs': 'Work that waits, such as the mail about a request. Only the number of the request stands there.',
  'payload-kv': 'Short notes of the program for itself.',
  'payload-locked-documents': 'Who has which entry open just now, by number.',
  'payload-preferences': 'How somebody has arranged their lists, by the number of their account.',
  'payload-migrations': 'The names of the steps in which the tables were made.',
}
