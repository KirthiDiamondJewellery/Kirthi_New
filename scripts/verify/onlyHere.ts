/** A value for every secret, long and found nowhere else, so that a trace of one in what browsers receive is noticed. */
export const MARKERS = { BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_verifymarker_0123456789abcdef', SMTP_PASS: 'verify-marker-of-the-mail-password', CRON_SECRET: 'verify-marker-of-the-timed-calls', VERCEL_AUTOMATION_BYPASS_SECRET: 'verify-marker-of-the-key-for-previews' }

/**
 * The checks that need a site of their own: they build it, fill it, change its settings or take its database away. A run
 * against a site that is online (--url) lists them by name as not run, so that nobody takes its report for the whole
 * verdict. tests/unit/verify.spec.ts keeps this list complete.
 */
export const ONLY_HERE: [id: string, title: string][] = [
  ['node', 'Node version matches the pinned version'],
  ['types', 'TypeScript, strict'],
  ['lint', 'Lint'],
  ['tests', 'Unit and integration tests, on a throwaway database'],
  ['schema', 'The migrations make exactly the tables the site asks for, with and without picture storage'],
  ['build', 'Database migration and production build'],
  ['first-account', 'The first account: not for whoever comes first, but by a link for the owner'],
  ['ahead', 'A tap opens the page at once: every kind of page can be fetched while its link is in view'],
  ['health', '/health: all is well with a photograph on the site, and not when the storage has lost it'],
  ['ai-switches', 'The AI settings never close the site to Google or Bing'],
  ['boutique', 'The Boutique: empty by default, and one published piece appears everywhere'],
  ['planted-faults', 'The checks notice faults put into a copy of the site on purpose'],
  ['template-piece', 'Piece page: full, minimal and stress entries at every width'],
  ['template-pages', 'Lists, collection, article, boutique, page and policy: full and minimal entries, paging, every width'],
  ['filled-lists', 'Links, words, data, pictures and headers of every page once more, with entries in the lists'],
  ['template-stories', 'Bridal stories, commissions and the house blocks: full, minimal, hostile and sixty photographs, at every width'],
  ['filled-stories', 'Links, words, data, pictures and headers of every page once more, with stories and commissions'],
  ['consent', 'Consent: no trace of the consent record, of a hidden block or of the day of a wedding reaches a visitor'],
  ['taking-down', 'Taking down a story and a commission: gone within seconds from everywhere'],
  ['request-form', 'The request form: a slip is said at the field, a line that hangs is noticed, and nothing typed is lost'],
  ['admin-journeys', 'Admin journeys: sign in, enquiry, upload, blocked publish, publish, edit, preview, restore, unpublish, consent'],
  ['admin-editing', 'Editing in the admin: two screens, the last word, no connection, links, a plan that is carried out, and a gold rate that waits for a yes'],
  ['admin-writing', 'An article and a bridal story, written through the screens and read on the site'],
  ['outage', 'The database is gone for a moment: what was built stays, the rest says so, and the site recovers by itself'],
  ['silence', 'The database falls silent, or takes nothing new: nobody waits long, everybody is told, and all of it works again at once'],
  ['films', 'Films: whole, named and with their words, and a silent one can be stopped. A list loads its own pictures only'],
  ['scroll-story', 'A story told while scrolling: the picture keeps its place, and each step uncovers its own'],
  ['slow-line', 'A slow line: every kind of page as it comes, its pictures and films, the way from page to page, and what never comes'],
  ['many-pieces', 'Two hundred pieces: every page of the Boutique, the lists for search engines, the time each takes, the gold rate, and the admin'],
  ['visual', 'Visual regression: a baseline for the home page'],
  ['audit', 'Dependency audit'],
]
