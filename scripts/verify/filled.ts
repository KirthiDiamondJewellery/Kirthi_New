import { aside, check } from './lib'
import { siteChecks } from './site'

/** What reads every page. An empty site gives it little to find fault with, and the site the house will have is a full one. */
const READERS = ['crawl', 'addresses', 'discoverability', 'crawlers', 'structured-data', 'content-rules', 'outside', 'media-rules', 'security']

/** The same questions once more, while the entries made by the check before stand in the lists. */
export const filled = (id: string, title: string, base: string, admin: { email: string; password: string }, entries: number) =>
  check(id, title, async ({ fail, note, skip }) => {
    if (!entries) return skip('It reads the entries that the check before it makes, and that one did not run.')
    // The test's own pages stand in no menu: that alone is not held against them.
    const found = await aside(READERS, () => siteChecks(base, base, { admin, unlinked: /^\/(pages\/)?(template|elsewhere)/ }))
    for (const missing of READERS.filter((r) => !found.some((f) => f.id === r))) fail(`${missing} did not run`)
    for (const r of found) {
      for (const n of r.notes) if (n.startsWith('FAIL: ')) fail(`${r.title}: ${n.slice(6)}`)
      // With photographs on the pages nothing has to be waited for any more.
      if (r.status === 'waiting') fail(`${r.title}: it found nothing to look at. ${r.reason}`)
      note(`${r.title}: ${r.notes.filter((n) => !n.startsWith('FAIL')).join(' ')}`)
    }
  })
