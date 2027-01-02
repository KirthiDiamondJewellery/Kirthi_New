import { spawnSync } from 'node:child_process'
import pg from 'pg'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { JUDGED } from '@/lib/cleanCopy'
import { markAsLive, whose } from '@/lib/liveDatabase'
import config from '@/payload.config'

/** A copy of the live database may be used for a preview only when nobody is left in it. */
const url = process.env.DATABASE_URL!, name = url.split('/').pop()!, copyUrl = `${url}_copy`
const on = async <T>(address: string, work: (c: pg.Client) => Promise<T>) => { const c = new pg.Client(address); await c.connect(); try { return await work(c) } finally { await c.end() } }
const server = (statement: string) => on(url.replace(/[^/]+$/, 'postgres'), (c) => c.query(statement))
const copyAgain = async () => { await server(`DROP DATABASE IF EXISTS ${name}_copy`); await server(`CREATE DATABASE ${name}_copy TEMPLATE ${name}`) }
/** The command as somebody types it. */
const run = (settings: Record<string, string>, ...command: string[]) => {
  const r = spawnSync('pnpm', ['-s', ...command], { encoding: 'utf8', env: { ...process.env, NODE_ENV: 'production', VERCEL_ENV: '', NEXT_PUBLIC_SITE_URL: 'https://house.test', ...settings } })
  return { ok: r.status === 0, said: r.stdout + r.stderr }
}
const clean = (address: string) => run({ COPY_DATABASE_URL: address }, 'clean:copy')
/** Asks every table the same question, and names those that say yes. */
const tables = async (address: string, question: (t: string) => string) => on(address, async (c) => {
  const { rows } = await c.query(`SELECT quote_ident(tablename) AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`)
  return (await c.query(rows.map(({ t }) => `SELECT '${t}' AS t, (${question(t)})::text AS answer`).join(' UNION ALL '))).rows as { t: string; answer: string }[]
})
/** Where one of these words stands, in whatever column. */
const traces = async (address: string, words: string) => (await tables(address, (t) => `SELECT count(*) FROM ${t} WHERE ${t}::text ~* '${words}'`)).filter((r) => r.answer !== '0').map((r) => r.t)

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
let payload: Payload
const make = async (collection: string, data: object, more: object = {}) => (await payload.create({ collection, data, ...more } as never)) as unknown as { id: number }
const picture = async (n: string, data: object = {}) => (await make('media', { alt: 'A picture', provenance: 'original', source: 'House', takenOn: '2026-01-01', ...data }, { file: { data: png, mimetype: 'image/png', name: `${n}.png`, size: png.length } })).id
const paper = async (n: string, kind: string) => (await make('documents', { title: `Paper of ${n}`, kind }, { file: { data: png, mimetype: 'image/png', name: `${n}.png`, size: png.length } })).id
const text = (...children: object[]) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: null, children } })
const upload = (value: number) => ({ type: 'upload', version: 3, format: '', id: `u${value}`, fields: null, relationTo: 'media', value })
const said = (words: string) => ({ type: 'paragraph', version: 1, format: '', indent: 0, direction: null, textFormat: 0, children: [{ type: 'text', version: 1, text: words, format: 0, style: '', mode: 'normal', detail: 0 }] })
/** Deletes an entry as the admin does it: into the trash, where the site has one. */
const throwAway = async (collection: 'bridal-stories' | 'testimonials' | 'people', id: number) => ((await config).collections.find((c) => c.slug === collection)?.trash ? payload.update({ collection, id, data: { deletedAt: new Date().toISOString() } as never }) : payload.delete({ collection, id }))
/** Words that stand only where a visitor never sees them. */
const PRIVATE = 'anita|900000000|colleague@|SECRET'

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  const user = await make('users', { email: 'colleague@test.invalid', password: 'a long enough pass phrase', role: 'owner' })
  await payload.login({ collection: 'users', data: { email: 'colleague@test.invalid', password: 'a long enough pass phrase' } })
  await payload.forgotPassword({ collection: 'users', data: { email: 'colleague@test.invalid' }, disableEmail: true })
  await payload.db.create({ collection: 'second-steps', data: { account: user.id, sealed: 'SECRET key', last: 1, spares: ['SECRET sum'], wrong: { of: 'SECRET' } } })
  await payload.db.updateOne({ collection: 'users', id: user.id, data: { usedPasses: { SECRET: 1 } } })
  // What the house shows.
  const ring = await picture('ring', { title: 'SECRET', peopleShown: 'Anita', location: 'SECRET', album: 'SECRET', tags: ['SECRET'], usageRights: 'SECRET' })
  const inText = await picture('in-the-text'), bride = await picture('meera')
  // The still of a film and the original of an extended picture are shown by nothing but these themselves.
  await payload.db.updateOne({ collection: 'media', id: ring, data: { poster: await picture('still'), sourceOriginal: await picture('original') } })
  const boutique = await make('boutiques', { name: 'Kochi', slug: 'kochi', phone: '+91 98470 86990', streetAddress: 'Test', locality: 'Kochi', enquiryEmail: 'colleague@test.invalid', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status: 'published' })
  await payload.updateGlobal({ slug: 'gold-rate', data: { warnTo: 'colleague@test.invalid' } })
  await make('pieces', { name: 'Solitaire', images: [{ image: ring }], certificateFile: await paper('solitaire', 'Certificate'), _status: 'published' })
  await make('policies', { title: 'How we work', body: text(said('A text.'), upload(inText)), _status: 'published' })
  // A page shows its pictures and papers in sections, which the database may keep in tables of their own or all in one column.
  await make('pages', { title: 'Craft', layout: [
    { blockType: 'image', media: await picture('in-a-section') }, { blockType: 'gallery', items: [{ item: await picture('in-a-row') }] },
    { blockType: 'certificate', file: await paper('panel', 'Certificate') }, { blockType: 'imageText', body: text(said('A text.'), upload(await picture('in-the-text-of-a-section'))) },
  ], _status: 'published' })
  await make('testimonials', { kind: 'testimonial', source: 'Meera', text: 'A ring for every day.', consentConfirmed: true })
  await make('testimonials', { kind: 'press', source: 'A newspaper', text: 'A line.', link: 'https://news.invalid/1' })
  // A story that visitors read, and what was written before and after it was published.
  const agreed = { confirmed: true, document: await paper('SECRET-consent', 'Consent'), notes: 'SECRET', signedOn: '2026-01-02' }
  const shown = await make('bridal-stories', { title: 'Meera', venue: 'SECRET', _status: 'draft' }, { draft: true }), takenOff = await picture('taken-off')
  await payload.update({ collection: 'bridal-stories', id: shown.id, data: { venue: 'By the sea', hero: bride, gallery: [{ item: takenOff }], consent: agreed, _status: 'published' } as never })
  await payload.update({ collection: 'media', id: takenOff, data: { withheld: true } })
  await payload.update({ collection: 'bridal-stories', id: shown.id, data: { venue: 'SECRET' } as never, draft: true })
  // What nobody has agreed to yet, and what is nobody's business.
  await make('bridal-stories', { title: 'Anita', brideName: 'Anita', hero: await picture('anita'), consent: { document: await paper('anita', 'Consent'), notes: 'Anita' }, _status: 'draft' }, { draft: true })
  await make('case-studies', { title: 'A ring for Anita', finished: [{ item: await picture('anita-ring') }], _status: 'draft' }, { draft: true })
  await make('testimonials', { kind: 'testimonial', source: 'Anita', text: 'Not agreed yet.' })
  // What the house showed once, and has deleted.
  await throwAway('bridal-stories', (await make('bridal-stories', { title: 'Anita and her sister', consent: agreed, _status: 'published' })).id)
  await throwAway('testimonials', (await make('testimonials', { kind: 'testimonial', source: 'Anita', text: 'Agreed once.', consentConfirmed: true })).id)
  await throwAway('people', (await make('people', { name: 'Anita, who has left', role: 'Setter' })).id)
  await paper('anita-old-ring', 'Certificate')
  await picture('anita-at-home', { alt: 'Anita at home' })
  const request = await make('enquiries', { name: 'Anita Test', phone: '+919000000001', message: 'For Anita', boutique: boutique.id, assignedTo: user.id, notes: 'SECRET' })
  await payload.db.create({ collection: 'payload-jobs', data: { taskSlug: 'mail-enquiry', input: { enquiry: request.id, note: 'SECRET' } } })
  const order = await payload.db.create({ collection: 'orders', data: { mode: 'live', state: 'held', reference: 'SECRET', token: 'SECRET', holdsPiece: 'SECRET', buyerName: 'Anita Test' } })
  await payload.db.create({ collection: 'order-events', data: { order: order.id, at: new Date().toISOString(), kind: 'note', what: 'note', text: 'SECRET' } })
  await make('complaints', { name: 'Anita Test', phone: '+919000000001', text: 'SECRET', via: 'phone', state: 'new' })
  await payload.updateGlobal({ slug: 'selling', data: { alertsTo: ['colleague@test.invalid'], bankDetails: 'SECRET', checkedBy: 'SECRET', signedBy: 'SECRET' } })
  await payload.kv.set('SECRET', { by: 'SECRET' })
  await payload.db.create({ collection: 'payload-preferences', data: { key: 'enquiries-list', user: { relationTo: 'users', value: user.id }, value: { search: 'Anita' } } })
  await make('audit-log', { userEmail: 'colleague@test.invalid', title: 'Anita', action: 'change' })
  await make('problems', { page: '/shop/[slug]', message: 'SECRET' })
  await on(url, markAsLive)
  // A database is copied only while nobody is in it.
  await payload.db.pool.end()
  await copyAgain()
}, 180_000)
afterAll(async () => { await server(`DROP DATABASE IF EXISTS ${name}_copy`) })

describe('pnpm clean:copy', () => {
  it('has an opinion on every kind of entry, so that a new one cannot be forgotten', async () => {
    expect((await config).collections.map((c) => c.slug).filter((slug) => !JUDGED.includes(slug))).toEqual([])
  })
  it('refuses the live database, whatever else is true', async () => {
    const before = await tables(url, (t) => `SELECT count(*) FROM ${t}`)
    expect(clean(url)).toMatchObject({ ok: false, said: expect.stringContaining('This is the live database') })
    expect(await tables(url, (t) => `SELECT count(*) FROM ${t}`)).toEqual(before)
    expect(run({ COPY_DATABASE_URL: '', DATABASE_URL: copyUrl }, 'clean:copy')).toMatchObject({ ok: false, said: expect.stringContaining('Say which database') })
  })
  it('does all of it or nothing', async () => {
    await on(copyUrl, (c) => c.query('ALTER TABLE media RENAME COLUMN usage_rights TO away'))
    const before = await tables(copyUrl, (t) => `SELECT count(*) FROM ${t}`)
    expect(clean(copyUrl)).toMatchObject({ ok: false, said: expect.stringContaining('usage_rights') })
    expect(await tables(copyUrl, (t) => `SELECT count(*) FROM ${t}`)).toEqual(before)
    expect((await on(copyUrl, whose)).owner).toBe('copy')
    await on(copyUrl, (c) => c.query('ALTER TABLE media RENAME COLUMN away TO usage_rights'))
  })
  it('leaves nobody in the copy, and everything that visitors see', async () => {
    expect((await traces(copyUrl, PRIVATE)).length).toBeGreaterThan(12)
    const { ok, said } = clean(copyUrl)
    expect({ ok, said }).toMatchObject({ ok: true })
    for (const line of ['1 request', '1 order', '1 complaint', '2 stories and commissions that are not published', '1 testimonial without consent', '3 papers', '4 photographs and films that nothing shows now', '1 account']) expect(said).toContain(`- ${line}`)
    expect(await traces(copyUrl, PRIVATE)).toEqual([])

    // Every table is as it was in the live database, apart from those that held somebody.
    const now = await tables(copyUrl, (t) => `SELECT md5(string_agg(${t}::text, '|' ORDER BY ${t}::text)) FROM ${t}`), live = await tables(url, (t) => `SELECT md5(string_agg(${t}::text, '|' ORDER BY ${t}::text)) FROM ${t}`)
    const changed = now.filter((r, i) => r.answer !== live[i].answer).map((r) => r.t)
    // Among the people of the house only somebody in the trash goes, where there is one.
    expect(changed.filter((t) => t !== 'people')).toEqual(['_boutiques_v', '_bridal_stories_v', '_bridal_stories_v_version_gallery', '_case_studies_v', '_case_studies_v_version_finished', '_selling_v', '_selling_v_texts', 'audit_log', 'boutiques', 'bridal_stories', 'bridal_stories_gallery', 'case_studies', 'case_studies_finished', 'complaints',
      'documents', 'enquiries', 'gold_rate', 'media', 'media_texts', 'order_events', 'orders', 'payload_jobs', 'payload_kv', 'payload_preferences', 'payload_preferences_rels', 'problems', 'second_steps', 'selling', 'selling_texts', 'testimonials', 'users', 'users_sessions'])
    const left = await on(copyUrl, async (c) => ({
      pictures: (await c.query('SELECT filename FROM media ORDER BY filename')).rows.map((r) => r.filename),
      papers: (await c.query('SELECT filename FROM documents ORDER BY filename')).rows.map((r) => r.filename),
      voices: (await c.query('SELECT source FROM testimonials ORDER BY id')).rows.map((r) => r.source),
      stories: (await c.query('SELECT title, venue, hero_id IS NOT NULL AS picture, consent_confirmed AS agreed FROM bridal_stories')).rows,
      listed: (await c.query('SELECT version_title AS title, version_venue AS venue, version__status AS status, latest FROM _bridal_stories_v')).rows,
      mark: (await whose(c)).owner,
    }))
    expect(left).toEqual({
      pictures: ['in-a-row.webp', 'in-a-section.webp', 'in-the-text-of-a-section.webp', 'in-the-text.webp', 'meera.webp', 'original.webp', 'ring.webp', 'still.webp'], papers: ['panel.png', 'solitaire.png'], voices: ['Meera', 'A newspaper'],
      stories: [{ title: 'Meera', venue: 'By the sea', picture: true, agreed: true }], listed: [{ title: 'Meera', venue: 'By the sea', status: 'published', latest: true }], mark: null,
    })
  })
  it('leaves a database that a preview can use, and that is not cleaned twice', async () => {
    expect(clean(copyUrl)).toMatchObject({ ok: false, said: expect.stringContaining('has been cleaned already') })
    const first = run({ DATABASE_URL: copyUrl }, 'owner:link', 'somebody@test.invalid')
    expect(first.said).toContain('The owner’s account has been made.')
  })
})
