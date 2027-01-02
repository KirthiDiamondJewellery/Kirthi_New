import { expect, it } from 'vitest'
import { Media } from '@/collections/Media'
import { dayBegins } from '@/lib/india'
import config from '@/payload.config'

/**
 * Who may do what, written down once and compared with the rules the site really uses. One letter for each rank, in this
 * order: stranger, contributor, editor, owner. "y" yes, "-" no, "p" a part of it (their own account, certificates).
 * "live" is the same question about something that is published.
 */
const CONTENT = { read: '-yyy', readVersions: '-yyy', create: '-yyy', 'create live': '--yy', update: '-yyy', 'update live': '--yy', delete: '--yy' }
const LIST = { read: '-yyy', create: '--yy', update: '--yy', delete: '--yy' }
const lists: Record<string, Record<string, string>> = {
  pieces: CONTENT, collections: CONTENT, journal: CONTENT, faqs: CONTENT, 'bridal-stories': CONTENT, 'case-studies': CONTENT, pages: CONTENT, policies: CONTENT, boutiques: CONTENT,
  authors: LIST, testimonials: LIST, people: LIST, timeline: LIST, techniques: LIST, redirects: LIST,
  media: { read: '-yyy', create: '-yyy', update: '-yyy', delete: '--yy' },
  documents: { read: '-pyy', create: '-yyy', update: '-pyy', delete: '--yy' },
  enquiries: { read: '--yy', create: '----', update: '--yy', delete: '---y' },
  users: { read: '-ppy', create: '---y', update: '-ppy', delete: '---y' },
  'second-steps': { read: '----', create: '----', update: '----', delete: '----' },
  'audit-log': { read: '---y', create: '----', update: '----', delete: '----' },
  problems: { read: '---y', create: '----', update: '----', delete: '---y' },
  leftovers: { read: '---p', create: '----', update: '----', delete: '----' },
  // Orders are written by the site's own steps alone. A complaint that comes by telephone is typed in by staff, and nobody deletes one by hand.
  orders: { read: '--yy', create: '----', update: '----', delete: '----' },
  'order-events': { read: '--yy', create: '----', update: '----', delete: '----' },
  complaints: { read: '--yy', create: '--yy', update: '--yy', delete: '----' },
}
const settings: Record<string, string> = { home: '--yy', 'gold-rate': '--yy', navigation: '--yy', facts: '--yy', announcements: '--yy', 'site-settings': '---y', 'banned-vocabulary': '---y', verification: '---y', selling: '---y' }
const fields: Record<string, string> = { 'media.approved create': '---y', 'media.approved update': '---y', 'media.withheld create': '--yy', 'media.withheld update': '--yy', 'users.role create': '---y', 'users.role update': '---y' }

type Rule = ((a: never) => unknown) | undefined
type Field = { name?: string; access?: Record<string, Rule>; fields?: Field[]; tabs?: Field[] }
const cfg = await config
const ranks = [null, ...['contributor', 'editor', 'owner'].map((role, i) => ({ id: i + 1, role, collection: 'users' }))]
const asked = (rule: Rule, user: unknown, more: object = {}) => rule!({ req: { user, payload: { config: cfg } }, ...more } as never)
const answers = async (rule: Rule, more?: object) => { let s = ''; for (const u of ranks) { const a = await asked(rule, u, more); s += a === true ? 'y' : a ? 'p' : '-' } return s }
const own = cfg.collections.filter((c) => !c.slug.startsWith('payload-'))

it('every list has its line in the table, and the rules say what the table says', async () => {
  expect(own.map((c) => c.slug).sort()).toEqual(Object.keys(lists).sort())
  const real: typeof lists = {}
  for (const c of own) { real[c.slug] = {}; for (const what of Object.keys(lists[c.slug])) { const [op, live] = what.split(' '); real[c.slug][what] = await answers((c.access as Record<string, Rule>)[op], live ? { data: { _status: 'published' } } : undefined) } }
  expect(real).toEqual(lists)
})
it('so do the settings', async () => {
  const real: Record<string, string[]> = {}
  for (const g of cfg.globals) real[g.slug] = [await answers(g.access.read as Rule), await answers(g.access.update as Rule)]
  expect(real).toEqual(Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, ['-yyy', v]])))
})
it('so do the fields that only some may fill in', async () => {
  const real: Record<string, string> = {}
  const walk = async (where: string, list: Field[]) => { for (const f of list) { for (const op of ['create', 'update']) { const at = `${where}.${f.name} ${op}`; if (at in fields) real[at] = f.access?.[op] ? await answers(f.access[op]) : 'open' } await walk(where, [...(f.fields ?? []), ...(f.tabs ?? [])]) } }
  for (const c of own) await walk(c.slug, c.fields as Field[])
  expect(real).toEqual(fields)
})
it('what opens an order, locks a piece or shows a PAN is given to nobody, whoever asks', async () => {
  const secret = ['orders.token', 'orders.sender', 'orders.holdsPiece', 'orders.panSealed', 'orders.dobSealed', 'complaints.sender']
  const real: Record<string, string> = {}
  const walk = async (where: string, list: Field[]) => { for (const f of list) { const at = `${where}.${f.name}`; if (secret.includes(at)) real[at] = `${await answers(f.access?.read)} ${(f as { hidden?: boolean }).hidden}`; await walk(where, [...(f.fields ?? []), ...(f.tabs ?? [])]) } }
  for (const c of own) await walk(c.slug, c.fields as Field[])
  expect(real).toEqual(Object.fromEntries(secret.map((at) => [at, '---- true'])))
})
it('a part is the right part: one’s own account, certificates, finished photographs whose right has not ended', async () => {
  const rule = (slug: string, op: string) => (own.find((c) => c.slug === slug)!.access as Record<string, Rule>)[op]
  for (const op of ['read', 'update']) expect([await asked(rule('users', op), ranks[1]), await asked(rule('documents', op), ranks[1])]).toEqual([{ id: { equals: 1 } }, { kind: { equals: 'Certificate' } }])
  const file = JSON.stringify(await asked(rule('media', 'read'), null, { isReadingStaticFile: true }))
  expect(file).toContain('"readyToPublish":{"equals":true}'); expect(file).toContain(`"greater_than_equal":"${dayBegins(new Date())}"`)
})
it('the list of pages on which a picture is used is for staff', async () => {
  const usage = (Media.endpoints || []).find((e) => e.path === '/:id/usage')!
  expect(((await usage.handler({ user: null, routeParams: { id: '1' } } as never)) as Response).status).toBe(401)
})
it('a sign-in ends with the working day, stays on this site, and stops after five wrong passwords', () => {
  expect(own.find((c) => c.slug === 'users')!.auth).toMatchObject({ maxLoginAttempts: 5, tokenExpiration: 60 * 60 * 8, cookies: { sameSite: 'Lax' } })
  expect(cfg.graphQL.disable).toBe(true)
})
