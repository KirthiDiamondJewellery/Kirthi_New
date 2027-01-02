/**
 * A whole run takes three quarters of an hour, most of it spent looking at one page after the other. On GitHub it is done in
 * four parts beside each other, each with a machine, a database and a build of its own, and join.ts makes one report of them.
 * On your own machine `pnpm verify` still does everything in one go.
 * No part may take longer than eighteen minutes. The longest checks are template-pages with ten minutes, template-stories and
 * tests with seven, performance and template-piece with four, and planted-faults with three: two of these seldom fit into one part.
 *
 * What stands in no list belongs to the last part. tests/unit/verify.spec.ts sees to it that every name is one of a check, that
 * none stands twice, and that .github/workflows/verify.yml starts every part there is.
 */
export const PARTS: Record<string, string[]> = {
  code: ['node', 'types', 'lint', 'tests', 'schema', 'slow-line', 'audit', 'admin-writing', 'many-pieces'],
  lists: ['template-pages', 'filled-lists', 'request-form', 'admin-editing'],
  stories: ['template-piece', 'template-stories', 'filled-stories', 'consent', 'taking-down', 'scroll-story'],
  site: [],
}
export const partOf = (id: string) => Object.keys(PARTS).find((name) => PARTS[name].includes(id)) ?? 'site'
