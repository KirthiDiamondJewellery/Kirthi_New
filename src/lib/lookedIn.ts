/** How the look for a person speaks of a list, and what of it visitors never see. Only `as` is needed. */
export type Looked = {
  /** What an entry is called in the answer to the person. {title} and {day}, on which it was made, are filled in. */
  as: string
  /** Boxes that the answer names when something is in them, as “with your name and your phone number”. */
  holds?: Record<string, string>
  /** The boxes with the name of the person whose entry it is, the best first. The answer begins with it. */
  person?: string[]
  /** Boxes that only staff see, `true` for all of them. One whose note says that it is not shown yet does not have to be named. */
  kept?: true | string[]
  /** Boxes in which nobody has written anything: the site fills them for itself. */
  skip?: string[]
  /** Where visitors read it when it has no page of its own. */
  at?: string
}

const YOU = { name: 'your name', credentials: 'your qualifications', role: 'your role', biography: 'a text about you', portrait: 'your portrait' }
const FILE = ['url', 'thumbnailURL', 'mimeType', 'prefix', '_objectKey', 'sizes']

/**
 * Where “Look for a person” looks: this is the one place that says it. Every box for words of a list that has a line here
 * is searched, in what is on the site, in drafts, in earlier versions and in the trash, and what is found stands on the
 * page in this order. A new list needs one line, and a test fails until it has one.
 */
export const LOOKED_IN: Record<string, Looked> = {
  enquiries: { as: 'your request of {day}', person: ['rightName', 'name'], kept: true, skip: ['doubt', 'sender'],
    holds: { name: 'your name', phone: 'your phone number', email: 'your e-mail address', boutique: 'the boutique you asked for', boutiqueChoice: 'the boutique you asked for', message: 'your message', piece: 'what it is about', context: 'what it is about', page: 'the page you sent it from', sender: 'a code made from your internet address', notes: 'our notes about it' } },
  'bridal-stories': { as: 'the bridal story “{title}”', kept: ['consent'] },
  'case-studies': { as: 'the story of a commission, “{title}”', kept: ['consent'] },
  testimonials: { as: 'what “{title}” has said about our house' },
  people: { as: 'your entry among the people of our house', person: ['name'], holds: YOU },
  authors: { as: 'your entry among the authors of our articles', person: ['name'], holds: YOU },
  users: { as: 'your account for our website', person: ['name'], holds: { name: 'your name', email: 'your e-mail address' }, kept: true, skip: ['salt', 'hash', 'resetPasswordToken', 'sessions'] },
  media: { as: 'the photograph or film “{title}”', kept: ['source', 'aiTool', 'aiNote', 'approvedBy', 'location', 'album', 'tags', 'usageRights'], skip: FILE },
  documents: { as: 'the paper “{title}”', kept: true, skip: FILE },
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
  'site-settings': { as: 'the settings of our website', kept: ['complaints'], at: '/' },
  facts: { as: 'the facts about our house', at: '/llms.txt' },
  announcements: { as: 'the notices on our website', at: '/' },
  redirects: { as: 'an old address of our website', kept: ['note'] },
  'gold-rate': { as: 'the settings of the gold rate', kept: true, skip: ['heldSession', 'warned', 'overruled'] },
  verification: { as: 'the settings of the nightly check', kept: true, skip: ['told'] },
  'banned-vocabulary': { as: 'the list of words we do not use', kept: true },
  'audit-log': { as: 'lines in the record of changes of our website', kept: true },
  problems: { as: 'a fault that our website has noted', kept: true, skip: ['key'] },
  leftovers: { as: 'the address of a file that waits to be deleted', kept: true },
}

/** Lists of the program itself in which nobody is looked for, and why. */
export const NOBODY_IN: Record<string, string> = {
  'payload-jobs': 'Work that waits, such as the mail about a request. Only the number of the request stands there.',
  'payload-kv': 'Short notes of the program for itself.',
  'payload-locked-documents': 'Who has which entry open just now, by number.',
  'payload-preferences': 'How somebody has arranged their lists, by the number of their account.',
  'payload-migrations': 'The names of the steps in which the tables were made.',
}
