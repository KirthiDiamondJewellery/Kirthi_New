/**
 * A whole run takes three quarters of an hour, most of it spent looking at one page after the other. On GitHub it is done in
 * four parts beside each other, each with a machine, a database and a build of its own, and join.ts makes one report of them.
 * On your own machine `pnpm verify` still does everything in one go.
 * Each part takes about twenty minutes, and a check that is added goes where that stays so. The longest are the tests and
 * template-pages with ten minutes each, template-stories with eight, scroll-story and buying-pages with more than five,
 * performance and template-piece with four, and planted-faults and many-pieces with three.
 *
 * What stands in no list belongs to the last part. tests/unit/verify.spec.ts sees to it that every name is one of a check, that
 * none stands twice, and that .github/workflows/verify.yml starts every part there is.
 */
export const PARTS: Record<string, string[]> = {
  code: ['node', 'types', 'lint', 'tests', 'schema', 'audit', 'slow-line', 'request-form', 'admin-editing', 'admin-writing'],
  lists: ['template-pages', 'filled-lists', 'many-pieces', 'buying-pages'],
  stories: ['template-stories', 'filled-stories', 'consent', 'taking-down', 'scroll-story', 'films', 'elsewhere', 'filled-elsewhere', 'outage', 'silence'],
  site: [],
}
export const partOf = (id: string) => Object.keys(PARTS).find((name) => PARTS[name].includes(id)) ?? 'site'
