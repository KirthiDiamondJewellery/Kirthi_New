import { readFileSync } from 'node:fs'
import { inspect } from 'node:util'
import { type Block, createLocalReq, type Field, getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { blocks } from '@/blocks'
import { Look as LookPage } from '@/components/admin/Look'
import { type Look, lookFor } from '@/lib/look'
import { LOOKED_IN, NOBODY_IN } from '@/lib/lookedIn'
import { finder, type Sought, understood } from '@/lib/lookFor'
import { dayInWords, indiaDate, momentInWords } from '@/lib/india'
import { placeOf } from '@/lib/placeOf'
import config from '@/payload.config'
import { orderFor } from '../shop'

/** One look for a person over all lists. Zubeida Testperson does not exist, nor does anybody else in this file. */
const NAME = 'Zubeida Testperson', PHONE = '+919847000001', MAIL = 'zubeida@test.invalid'
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }))
vi.mock('@payloadcms/ui', () => ({ Gutter: 'div', SetStepNav: () => null }))

let payload: Payload, n = 0
const token: Record<string, string> = {}
type Doc = Record<string, unknown> & { id: number }
type Answer = Look & { errors?: { message: string }[] }
const send = async (who: string | undefined, body: string, method = 'POST', headers = {}) => {
  const r = await handleEndpoints({ config, request: new Request('http://localhost/api/enquiries/look', { method, headers: { 'content-type': 'application/json', ...(who ? { authorization: `JWT ${token[who]}` } : {}), ...headers }, body: method === 'GET' ? undefined : body }) })
  return { status: r.status, kept: r.headers.get('cache-control'), json: (await r.json()) as Answer }
}
const look = async (typed: string, who = 'owner') => { const { status, json } = await send(who, JSON.stringify({ typed })); expect(status, json.errors?.[0]?.message).toBe(200); return json }
const all = (l: Look) => l.lists.flatMap((g) => g.entries.map((e) => ({ ...e, list: g.list })))
/** The one entry that a look finds under this list. */
const only = async (list: string, typed: string, who?: string) => { const found = all(await look(typed, who)).filter((e) => e.list === list); expect(found.map((e) => e.title), typed).toHaveLength(1); return found[0] }
const make = async (collection: string, data: object, more: object = {}) => (await payload.create({ collection: collection as 'pages', data: data as never, ...more })) as unknown as Doc
const change = (collection: string, id: number, data: object, more: object = {}) => payload.update({ collection: collection as 'pages', id, data: data as never, ...more })
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const file = (name = `picture-${++n}.png`) => ({ file: { data: png, mimetype: 'image/png', name, size: png.length } })
const details = { alt: 'A ring', provenance: 'original', source: 'Studio', takenOn: '2026-01-01' }
const picture = (data: object = {}, name?: string) => make('media', { ...details, ...data }, file(name))
const text = (words: string) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', textFormat: 0, textStyle: '', children: [{ type: 'text', text: words, detail: 0, format: 0, mode: 'normal', style: '', version: 1 }] }] } })
let paper: Doc
const story = (data: object) => make('bridal-stories', { title: `A wedding ${++n}`, consent: { confirmed: true, document: paper.id }, _status: 'published', ...data })
const page = (data: object) => make('pages', { title: `A page ${++n}`, _status: 'published', ...data })
const sql = async (question: string, values: unknown[] = []) => (await payload.db.pool.query(question, values)).rows
/** Whether something is looked for in this question to the database. Who is signed in is asked over the same connections. */
const looks = ([q]: unknown[]) => String((q as { text?: string }).text ?? q).includes(' ~ $1')
const watched = () => { const asked = vi.spyOn(payload.db.pool, 'query'); return () => asked.mock.calls.filter(looks).length }

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const role of ['owner', 'editor', 'contributor'] as const) {
    const account = { email: `${role}@test.invalid`, password: 'a long enough pass phrase' }
    await payload.create({ collection: 'users', data: { ...account, role, name: `The ${role}` } })
    token[role] = ((await (await handleEndpoints({ config, request: new Request('http://localhost/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(account) }) })).json()) as { token: string }).token
  }
  paper = await make('documents', { title: 'A signed paper', kind: 'Consent' }, file('signed.png'))
}, 120_000)
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs() })
afterAll(async () => { await payload.db.destroy?.() })

describe('who may look', () => {
  const record = () => payload.count({ collection: 'audit-log', where: { action: { equals: 'looked for a person' } } })
  it('a stranger and a contributor are told nothing, not even whether somebody was found', async () => {
    const request = await make('enquiries', { name: 'Yasodhara Testperson', phone: '+919000000001' })
    const before = (await record()).totalDocs, asked = watched()
    for (const who of [undefined, 'contributor']) {
      const there = await send(who, JSON.stringify({ typed: 'Yasodhara' })), nobody = await send(who, JSON.stringify({ typed: 'Nobodyatall' })), broken = await send(who, '{')
      expect([there.status, nobody.status, broken.status]).toEqual([403, 403, 403])
      expect(there).toEqual(nobody); expect(there).toEqual(broken)
      expect(JSON.stringify(there.json)).not.toMatch(/Yasodhara|lists/)
    }
    expect(asked()).toBe(0)
    expect((await record()).totalDocs).toBe(before)
    for (const who of ['editor', 'owner']) expect(all(await look('Yasodhara', who)).map((e) => e.id)).toEqual([request.id])
    expect(asked()).toBeGreaterThan(0)
  })
  it('for everybody else the page itself is not there', () => {
    const open = (role?: string) => () => LookPage({ initPageResult: { req: { user: role ? { role } : null } } } as never)
    for (const role of ['contributor', undefined]) expect(open(role)).toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/)
    for (const role of ['owner', 'editor']) expect(open(role)).not.toThrow()
  })
  it('the answer is kept by no browser and nothing on the way, and an address with a name in it answers nothing', async () => {
    expect((await send('owner', JSON.stringify({ typed: NAME }))).kept).toBe('no-store')
    const byAddress = await send('owner', '', 'GET')
    expect(byAddress.status).toBeGreaterThanOrEqual(400); expect(byAddress.status).toBeLessThan(500)
    expect(byAddress.json.lists).toBeUndefined()
  })
  it('what cannot be looked for is said, and is no look', async () => {
    const before = (await record()).totalDocs
    for (const body of ['{', '{}', '{"typed":7}', '{"typed":"  "}']) { const { status, json } = await send('editor', body); expect([status, json.errors?.[0].message]).toEqual([400, 'Type a name, a number or an e-mail address.']) }
    expect((await record()).totalDocs).toBe(before)
  })
})

/** Every box for words, with the way to it. It is written anew here, so that what the look has forgotten cannot be forgotten here as well. */
type Box = { path: string; type: string; many?: boolean; block?: string }
const WORDS = ['text', 'textarea', 'email', 'richText', 'json', 'code']
const boxesOf = (fields: Field[], at = '', block?: string): Box[] => fields.flatMap((f): Box[] =>
  f.type === 'tabs' ? f.tabs.flatMap((t) => boxesOf(t.fields, 'name' in t && t.name ? `${at}${t.name}.` : at, block))
  : f.type === 'blocks' ? (f.blocks as Block[]).flatMap((b) => boxesOf(b.fields, `${at}${f.name}.0.`, b.slug))
  : f.type === 'array' ? boxesOf(f.fields, `${at}${f.name}.0.`, block)
  : f.type === 'group' && 'name' in f && f.name ? boxesOf(f.fields, `${at}${f.name}.`, block)
  : 'fields' in f ? boxesOf(f.fields, at, block)
  : 'name' in f && WORDS.includes(f.type) && f.name !== 'id' && f.name !== 'blockType' ? [{ path: at + f.name, type: f.type, many: 'hasMany' in f && f.hasMany, block }] : [])
/** Eight words that stand nowhere else. An entry has each of them in a box of its own, so it is found only when all of these boxes are searched. */
const EIGHT = ['Ambujam', 'Bhanumathi', 'Chellamma', 'Devaki', 'Ettikutty', 'Fathimabi', 'Gomathi', 'Haimavathi']
const byEight = (boxes: Box[]) => Array.from({ length: Math.ceil(boxes.length / 8) }, (_, i) => boxes.slice(i * 8, i * 8 + 8))
/** An entry with these boxes and nothing else in it, and what the boxes are called. The last box takes the words that are left. */
const filled = (fields: Field[], boxes: Box[], eight = EIGHT) => {
  const data: Record<string, unknown> = {}, kinds = [...new Set(boxes.flatMap((b) => b.block ?? []))], isRow = (step?: string) => /^\d+$/.test(step ?? '')
  const paths = boxes.map(({ path, type, many, block }, i) => {
    const words = i === boxes.length - 1 ? eight.slice(i).join(' ') : eight[i], steps = path.replace('layout.0', `layout.${kinds.indexOf(block!)}`).split('.')
    let here = data
    steps.forEach((step, s) => {
      if (s === steps.length - 1) here[step] = type === 'richText' ? text(words) : many ? [words] : words
      else here = (here[step] ??= isRow(steps[s + 1]) ? [] : isRow(step) ? { id: (++n).toString(16).padStart(24, '0'), ...(steps[s - 1] === 'layout' ? { blockType: block } : {}) } : {}) as Record<string, unknown>
    })
    return steps.join('.')
  })
  return { data, names: paths.map((p) => placeOf(fields, data, p)).sort().join(' + ') }
}
/** Boxes that are left out on purpose. Each is something only the site itself reads, or a sentence of its own. */
const LEFT_OUT: Record<string, string[]> = {
  '*': ['savedFrom', 'prepared'],
  media: ['prefix', '_objectKey', 'url', 'thumbnailURL', 'mimeType', 'sizes.thumb.url', 'sizes.thumb.mimeType', 'sizes.thumb.filename', 'sizes.blur.url', 'sizes.blur.mimeType', 'sizes.blur.filename'],
  documents: ['prefix', '_objectKey', 'url', 'thumbnailURL', 'mimeType'],
  enquiries: ['doubt', 'sender'], users: ['resetPasswordToken', 'salt', 'hash', 'usedPasses'], 'audit-log': ['about', 'once'], problems: ['key'],
  'gold-rate': ['heldSession', 'warned', 'overruled'], verification: ['told'],
  orders: ['token', 'sender', 'holdsPiece', 'panSealed', 'dobSealed'], 'order-events': ['key'], complaints: ['sender'], selling: ['mailProvenFor'],
}
const searched = (slug: string, fields: Field[]) => boxesOf(fields).filter((b) => ![...LEFT_OUT['*'], ...(LEFT_OUT[slug] ?? [])].includes(b.path))
/** The owner may open a file that waits to be deleted only once the store has refused it. */
const needed = (slug: string) => (slug === 'leftovers' ? { tries: 1 } : {})

describe('every list', () => {
  const lists = () => payload.config.collections.filter((c) => LOOKED_IN[c.slug]), settings = () => payload.config.globals.filter((g) => LOOKED_IN[g.slug])
  const owner = async () => createLocalReq({ user: { ...(await payload.find({ collection: 'users', where: { email: { equals: 'owner@test.invalid' } } })).docs[0], collection: 'users' } as never }, payload)
  // An entry with one box alone is more than the tables would take.
  beforeAll(async () => {
    for (const { t, c } of await sql(`SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = 'public' AND is_nullable = 'NO' AND column_name NOT IN ('id', 'order', '_order', 'parent_id', '_parent_id', 'path')`)) await sql(`ALTER TABLE "${t}" ALTER COLUMN "${c}" DROP NOT NULL`)
  })
  const through = async (typed = EIGHT.join(' ')) => all(await lookFor(await owner(), understood(typed) as Sought, { entries: 1000, places: 1000 }))
  const told = (e: { places: { name: string }[] }) => e.places.map((p) => p.name).sort().join(' + ')

  it('and every setting is either searched, or it is said why nobody is looked for in it', () => {
    const there = [...payload.config.collections, ...payload.config.globals].map((c) => c.slug)
    expect([...Object.keys(LOOKED_IN), ...Object.keys(NOBODY_IN)].sort()).toEqual([...there].sort())
    for (const [slug, why] of Object.entries(NOBODY_IN)) {
      expect(why.length).toBeGreaterThan(20)
      // A list of the house may stand here only when every box for words in it is hidden from everybody.
      if (!slug.startsWith('payload-')) expect(boxesOf(payload.config.collections.find((c) => c.slug === slug)!.fields.filter((f) => !('hidden' in f && f.hidden))), slug).toEqual([])
    }
  })
  it('has every box that is named in its line', () => {
    const ways = (fields: Field[], at = ''): string[] => fields.flatMap((f): string[] =>
      f.type === 'tabs' ? f.tabs.flatMap((t) => ways(t.fields, 'name' in t && t.name ? `${at}${t.name}.` : at))
      : 'name' in f && f.name ? [at + f.name, ...('fields' in f ? ways(f.fields, `${at}${f.name}.`) : [])] : 'fields' in f ? ways(f.fields, at) : [])
    let named = 0
    for (const { slug, fields } of [...lists(), ...settings()]) {
      const { holds = {}, beside = {}, person = [], own = () => [], kept = [], skip = [] } = LOOKED_IN[slug], there = ways(fields)
      // Where the files of a list lie is known only once there is a store for them.
      const boxes = [...Object.keys(holds), ...Object.keys(beside), ...person, ...own({}), ...own({ rightPhone: '1' }), ...(kept === true ? [] : kept), ...skip.filter((b) => !['prefix', '_objectKey'].includes(b))]
      expect(boxes.filter((b) => !there.includes(b)), slug).toEqual([]); named += boxes.length
    }
    expect(named).toBeGreaterThan(50)
  })
  it('is searched in every box for words, and says in which boxes somebody stands', async () => {
    const want: string[] = []
    let boxes = 0
    for (const c of lists()) for (const eight of byEight(searched(c.slug, c.fields))) {
      const { data, names } = filled(c.fields, eight), { id } = await payload.db.create({ collection: c.slug, data: { ...needed(c.slug), ...data } }) as Doc
      want.push(`${c.slug} ${id}: ${names}`); boxes += eight.length
    }
    expect(boxes).toBeGreaterThan(500)
    expect((await through()).map((e) => `${e.list} ${e.id}: ${told(e)}`).sort()).toEqual(want.sort())
  })
  it('what the site fills in for itself in these lists is no person', async () => {
    let boxes = 0
    for (const c of lists()) for (const eight of byEight(boxesOf(c.fields).filter((b) => [...LEFT_OUT['*'], ...(LEFT_OUT[c.slug] ?? [])].includes(b.path)))) {
      await payload.db.create({ collection: c.slug, data: { ...needed(c.slug), ...filled(c.fields, eight, EIGHT.map(() => 'Siteownword')).data } }); boxes += eight.length
    }
    expect(boxes).toBeGreaterThan(20)
    expect(await through('Siteownword')).toEqual([])
  })
  it('is searched in its earlier versions too, in the same boxes', async () => {
    // Longer words, which those of the entries above do not hold.
    const want: string[] = [], longer = EIGHT.map((w) => `${w}kutty`), at = '2026-12-01T06:00:00.000Z', later = '2026-12-02T06:00:00.000Z'
    for (const c of lists().filter((l) => l.versions)) for (const eight of byEight(searched(c.slug, c.fields))) {
      const { data, names } = filled(c.fields, eight, longer), { id } = await payload.db.create({ collection: c.slug, data: {} }) as Doc
      const version = async (versionData: object, day: string) => (await payload.db.createVersion({ collectionSlug: c.slug as 'pages', parent: id, versionData: versionData as never, autosave: false, createdAt: day, updatedAt: day })) as unknown as Doc
      const v = await version(data, at)
      // A newer one without the words, so that this is an earlier one.
      await version({}, later)
      want.push(`${c.slug} ${id} /admin/collections/${c.slug}/${id}/versions/${v.id}: ${names}`)
    }
    const got = await through(longer.join(' '))
    for (const e of got) expect(e.notes.join(' ')).toMatch(/^It is a draft\. Only in an earlier version, of 1 December 2026 at 11:30/)
    expect(got.map((e) => `${e.list} ${e.id} ${e.href}: ${told(e)}`).sort()).toEqual(want.sort())
  })
  it('so are the settings, and the earlier versions of the home page', async () => {
    const parts = settings().map((g) => ({ g, eights: byEight(searched(g.slug, g.fields)) })), longer = EIGHT.map((w) => `${w}amma`)
    for (let round = 0; round < Math.max(...parts.map((p) => p.eights.length)); round++) {
      const want: string[] = [], now = parts.filter((p) => p.eights[round])
      for (const { g, eights } of now) {
        const { data, names } = filled(g.fields, eights[round], longer)
        await sql(`DELETE FROM "${g.slug.replaceAll('-', '_')}"`)
        await payload.db.createGlobal({ slug: g.slug as 'home', data: data as never })
        want.push(`/admin/globals/${g.slug}: ${names}`)
      }
      expect((await through(longer.join(' '))).map((e) => `${e.href}: ${told(e)}`).sort()).toEqual(want.sort())
      for (const { g } of now) await sql(`DELETE FROM "${g.slug.replaceAll('-', '_')}"`)
    }
    await payload.updateGlobal({ slug: 'home', data: { kicker: 'With Devayani Testperson' } }); await payload.updateGlobal({ slug: 'home', data: { kicker: 'Without her' } })
    const [home] = await through('Devayani Testperson')
    expect(home.href).toMatch(/^\/admin\/globals\/home\/versions\/\d+$/); expect(home.open).toEqual([])
  })
})

describe('where visitors can see it', () => {
  // Said wherever somebody is named in a story and it may be about somebody else.
  const whose = ' [If it is about them, add its title, its address and what we keep with it.]'
  it('a published story, while its consent and a hidden section are for staff only', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://house.test')
    const { id } = await story({ title: 'By the water', brideName: 'Revathi Storyname', consent: { confirmed: true, document: paper.id, notes: 'Agreed by Bhavani Noteperson.' }, layout: [{ blockType: 'richText', hidden: true, body: text('With Chandrika Hiddenperson.') }, { blockType: 'pullQuote', quote: 'Said by Damayanti Quoteperson.' }] })
    const bride = await only('bridal-stories', 'Revathi Storyname')
    expect(bride).toMatchObject({ id, title: 'By the water', href: `/admin/collections/bridal-stories/${id}`, seen: true, open: ['/brides/by-the-water'], places: [{ name: 'The bride’s name or initials, as she permits', text: 'Revathi Storyname', seen: true }] })
    // No name stands in the title of the signed paper, so it is not found by itself. The answer names it beside the story.
    const kept = ' With it we keep the signed consent paper and our notes about the consent, which no page shows.'
    expect(bride.says).toBe(`The bridal story “By the water”. Everybody can see it at https://house.test/brides/by-the-water.${kept}`)
    // A bride may allow her initials alone. Her name then stands only in what staff see, and the story is hers all the same: she hears where it is.
    for (const [typed, place] of [['Bhavani Noteperson', 'Consent to publish, Notes'], ['Chandrika Hiddenperson', 'Content, section 1 (Text), Body']])
      expect(await only('bridal-stories', typed)).toMatchObject({ seen: false, open: ['/brides/by-the-water'], places: [{ name: place, seen: false }], notes: [] })
    expect((await only('bridal-stories', 'Bhavani Noteperson')).says).toBe(bride.says)
    expect((await only('bridal-stories', 'Chandrika Hiddenperson')).says).toBe(`A note with a bridal story, under “Content, section 1 (Text), Body”. Only our staff can see it.${whose}`)
    expect((await only('bridal-stories', 'Damayanti Quoteperson')).open).toEqual(['/brides/by-the-water'])
    await make('case-studies', { title: 'A ring for two', clientQuote: 'Said by Gayathri Clientname.', finished: [{ item: (await picture()).id }], consent: { confirmed: true, document: paper.id, notes: 'Signed by Kousalya Consentname.' }, _status: 'published' })
    expect((await only('case-studies', 'Kousalya Consentname')).says).toBe('The story of a commission, “A ring for two”, with its pictures. Everybody can see it at https://house.test/bespoke/a-ring-for-two. With it we keep the signed consent paper and our notes about the consent, which no page shows.')
    expect((await only('case-studies', 'Gayathri Clientname')).says).toMatch(/^The story of a commission that mentions you, under “[^”]+”\. Everybody can see it at https:\/\/house\.test\/bespoke\/a-ring-for-two\. \[/)
    // A section can have a name by which staff find it again. No page shows that name.
    const { slug } = await page({ title: 'About us', layout: [{ blockType: 'pullQuote', blockName: 'By Ezhil Sectionname', quote: 'Kind.' }] })
    expect(await only('pages', 'Ezhil Sectionname')).toMatchObject({ seen: false, open: [`/${slug}`], places: [{ seen: false }], says: 'A note with the page “About us”, under “Content, section 1 (Pull quote), Block Name”. Only our staff can see it.' })
  })
  it('not a draft, nor a change that is not published yet', async () => {
    const draft = await story({ brideName: 'Eesha Draftname', _status: 'draft' })
    expect(await only('bridal-stories', 'Eesha Draftname')).toMatchObject({ id: draft.id, open: [], notes: ['It is a draft. Only staff can see it.'], says: `The bridal story “${draft.title}”, with the signed consent paper. Only our staff can see it.` })
    const live = await story({ brideName: 'Initials only' })
    await change('bridal-stories', live.id, { brideName: 'Fatima Changename', _status: 'draft' }, { draft: true })
    expect(await only('bridal-stories', 'Fatima Changename')).toMatchObject({ id: live.id, seen: false, open: [`/brides/${live.slug}`], notes: ['It stands in a change that is not published yet.'], says: expect.stringMatching(/ Everybody can see it at .* With it we keep the signed consent paper and a change that is not published yet, which no page shows\.$/) })
    // Such a change may hold the name as well as what is on the site. Neither of them is an earlier version.
    const both = await story({ brideName: 'Fathima Bothname' })
    await change('bridal-stories', both.id, { timeTaken: '4 weeks', _status: 'draft' }, { draft: true })
    expect(await only('bridal-stories', 'Fathima Bothname')).toMatchObject({ seen: true, notes: ['It also stands in a change that is not published yet.'], says: expect.stringMatching(/ With it we keep the signed consent paper and a change that is not published yet, which no page shows\.$/) })
  })
  it('not a section that is hidden in such a change, nor one of a kind that the site no longer has', async () => {
    const live = await story({})
    await change('bridal-stories', live.id, { layout: [{ blockType: 'richText', hidden: true, body: text('With Fareeda Hiddenchange.') }], _status: 'draft' }, { draft: true })
    expect((await only('bridal-stories', 'Fareeda Hiddenchange')).says).toBe(`A change to a bridal story that is not published yet. Only our staff can see it.${whose}`)
    const old = (await payload.db.create({ collection: 'pages', data: { title: 'From before', slug: 'from-before', _status: 'published', layout: [{ blockType: 'noLongerHere', text: 'With Meenakshi Goneblock.' }] } })) as unknown as Doc
    expect(await only('pages', 'Meenakshi Goneblock')).toMatchObject({ id: old.id, seen: false, open: ['/from-before'], places: [], notes: ['It stands in a part of it that cannot be shown here.'], says: 'A note with the page “From before”. Only our staff can see it.' })
  })
  it('not what lies in the trash, nor an earlier version', async () => {
    const gone = await story({ brideName: 'Gayathri Trashname' })
    await change('bridal-stories', gone.id, { deletedAt: '2026-12-20T06:00:00.000Z' }, { context: { internal: true } })
    const trashed = await only('bridal-stories', 'Gayathri Trashname')
    expect(trashed).toMatchObject({ open: [], href: `/admin/collections/bridal-stories/trash/${gone.id}` })
    expect(trashed.notes).toEqual(['In the trash since 20 December 2026. Only staff can see it.'])
    expect(trashed.says).toBe(`The bridal story “${gone.title}”, with the signed consent paper. Only our staff can see it.`)
    const renamed = await story({ brideName: 'Hemalatha Oldname' })
    await change('bridal-stories', renamed.id, { brideName: 'H.' })
    const old = await only('bridal-stories', 'Hemalatha Oldname')
    expect(old).toMatchObject({ seen: false, open: [`/brides/${renamed.slug}`], says: expect.stringMatching(/ Everybody can see it at .* With it we keep the signed consent paper and an earlier version of it, which no page shows\.$/) }); expect(old.href).toMatch(new RegExp(`^/admin/collections/bridal-stories/${renamed.id}/versions/\\d+$`))
    expect(old.notes[0]).toMatch(/^Only in an earlier version, of \d+ \w+ \d{4} at \d+:\d+ [ap]m\.$/)
    // The same name in the entry as it is now, and in versions before it: both are said.
    await change('bridal-stories', renamed.id, { brideName: 'Hemalatha Oldname', timeTaken: '4 weeks' })
    expect((await only('bridal-stories', 'Hemalatha Oldname'))).toMatchObject({ open: [expect.stringMatching(/^\/brides\//)], notes: ['It stands in 1 earlier version too.'], says: expect.stringMatching(/ With it we keep the signed consent paper and an earlier version of it, which no page shows\.$/) })
    // Taken out once more, it is left in both of them.
    await change('bridal-stories', renamed.id, { brideName: 'H.' })
    const both = await only('bridal-stories', 'Hemalatha Oldname')
    expect(both.notes).toEqual([expect.stringMatching(/^Only in an earlier version, of /), 'It stands in 1 earlier version too.'])
    expect(both.says).toMatch(/^The bridal story “.*”\. Everybody can see it at .* With it we keep the signed consent paper and 2 earlier versions of it, which no page shows\.$/)
    // A box that is gone from the entry is not told as if it were still there: the earlier version is what is left of it.
    const hid = await story({ consent: { confirmed: true, notes: 'Signed by Iravati Hiddenonce.', document: paper.id }, layout: [{ blockType: 'richText', hidden: true, body: text('With Ishani Hiddenguest.') }] })
    // What belongs to the story is told as it is now.
    await change('bridal-stories', hid.id, { layout: [], consent: { confirmed: true, document: paper.id, notes: 'Signed.' } })
    expect((await only('bridal-stories', 'Ishani Hiddenguest')).says).toBe(`An earlier version of a bridal story. Only our staff can see it.${whose}`)
    expect((await only('bridal-stories', 'Iravati Hiddenonce')).says).toMatch(/\. With it we keep the signed consent paper, our notes about the consent and an earlier version of it, which no page shows\.$/)
    // As long as the story is not on the site, its earlier versions are not either.
    await change('bridal-stories', renamed.id, { _status: 'draft' })
    const quiet = { open: [], says: `The bridal story “${renamed.title}”, with the signed consent paper and 2 earlier versions of it. Only our staff can see it.` }
    expect((await only('bridal-stories', 'Hemalatha Oldname'))).toMatchObject({ ...quiet, notes: [expect.stringMatching(/^It is a draft\. Only in an earlier version, .* Only staff can see it\.$/), 'It stands in 1 earlier version too.'] })
    // From the trash the story goes by itself, and its earlier versions with it.
    await change('bridal-stories', renamed.id, { deletedAt: '2026-12-20T06:00:00.000Z' }, { context: { internal: true } })
    expect(await only('bridal-stories', 'Hemalatha Oldname')).toMatchObject({ ...quiet, href: expect.stringContaining(`/trash/${renamed.id}/versions/`), notes: [expect.stringMatching(/^In the trash since 20 December 2026\. Only in an earlier version, .* Only staff can see it\.$/), 'It stands in 1 earlier version too.'] })
  })
  it('of an entry that only mentions somebody the answer names what does', async () => {
    /** A section that is hidden is for the staff alone. */
    const BOX = 'Content, section 1 (Call to action), Heading', kept = (...names: string[]) => names.map((text) => ({ blockType: 'callToAction', hidden: true, heading: text, action: 'call' }))
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://house.test')
    const author = await make('authors', { name: 'Nobody else', credentials: 'Gemmologist' }), article = await make('journal', { title: 'On light', slug: 'on-light', author: author.id, summary: 'About light.', directAnswer: 'Light is returned by the facets of a stone.', layout: kept('By Fousiya Keptname'), _status: 'published' }), at = { seen: false, open: ['/journal/on-light'] }
    expect(await only('journal', 'Fousiya Keptname')).toMatchObject({ ...at, places: [{ name: BOX, seen: false }], says: `A note with the article “On light”, under “${BOX}”. Only our staff can see it.` })
    await change('journal', article.id, { subtitle: 'Told by Gowri Changename', _status: 'draft' }, { draft: true })
    expect(await only('journal', 'Gowri Changename')).toMatchObject({ ...at, says: 'A change to the article “On light” that is not published yet. Only our staff can see it.' })
    expect((await only('journal', 'Fousiya Keptname')).says).toBe(`A note with the article “On light”, under “${BOX}”, and a change to it that is not published yet. Only our staff can see them.`)
    await change('journal', article.id, { subtitle: 'Told by Gowri Changename', _status: 'published' })
    expect(await only('journal', 'Gowri Changename')).toMatchObject({ seen: true, open: at.open, says: expect.stringMatching(/^The article “On light”\. Everybody can see it at https:\/\/house\.test\/journal\/on-light\./) })
    await change('journal', article.id, { subtitle: 'Told by nobody', layout: kept('Told by Gowri Changename', 'By Fousiya Keptname'), _status: 'published' })
    expect((await only('journal', 'Gowri Changename')).says).toBe(`A note with the article “On light”, under “${BOX}”, and 2 earlier versions of it. Only our staff can see them.`)
    await change('journal', article.id, { layout: [], _status: 'published' })
    expect(await only('journal', 'Gowri Changename')).toMatchObject({ ...at, says: '3 earlier versions of the article “On light”. Only our staff can see them.' })
    expect((await only('journal', 'Fousiya Keptname')).says).toBe('4 earlier versions of the article “On light”. Only our staff can see them.')
    // Tags are told to search engines, so everybody may read them.
    await change('journal', article.id, { tags: ['By Fousiya Tagname'], _status: 'published' }); expect(await only('journal', 'Fousiya Tagname')).toMatchObject({ seen: true, places: [{ name: 'Tags', seen: true }] })
  })
  it('one earlier version is one, and an entry that is not on the site has no address', async () => {
    const quiet = await page({ title: 'Quiet hours', introduction: 'Kept by Jameela Onceonly.' })
    await change('pages', quiet.id, { introduction: 'Kept by nobody.' })
    const once = 'An earlier version of the page “Quiet hours”. Only our staff can see it.'
    expect((await only('pages', 'Jameela Onceonly')).says).toBe(once)
    await change('pages', quiet.id, { _status: 'draft' })
    expect(await only('pages', 'Jameela Onceonly')).toMatchObject({ open: [], says: once })
    await page({ title: 'Loud hours', introduction: 'Kept by Kadeeja Draftonly.', _status: 'draft' })
    expect(await only('pages', 'Kadeeja Draftonly')).toMatchObject({ open: [], says: 'The page “Loud hours”. Only our staff can see it.' })
  })
  it('a testimonial where a page shows it, and only once the person has agreed', async () => {
    const t = await make('testimonials', { source: 'Indira Quotename', text: 'Kind.', consentConfirmed: true })
    expect(await only('testimonials', 'Indira Quotename')).toMatchObject({ open: [], notes: ['No page shows it. Only staff can see it.'], says: 'What “Indira Quotename” has said about our house. Only our staff can see it.' })
    const shown = await page({ layout: [{ blockType: 'testimonial', testimonial: t.id }] })
    await page({ layout: [{ blockType: 'testimonial', testimonial: t.id, hidden: true }] })
    await page({ layout: [{ blockType: 'testimonial', testimonial: t.id }], _status: 'draft' })
    expect((await only('testimonials', 'Indira Quotename')).open).toEqual([`/${shown.slug}`])
    await change('testimonials', t.id, { consentConfirmed: false })
    expect((await only('testimonials', 'Indira Quotename')).open).toEqual([])
  })
  it('people of the house where a page shows all of them, or this one', async () => {
    const [here, other] = [await make('people', { name: 'Janaki Housename', role: 'Setter' }), await make('people', { name: 'Kamala Housename', role: 'Polisher' })]
    const chosen = await page({ layout: [{ blockType: 'people', mode: 'manual', people: [other.id] }] })
    expect((await only('people', 'Janaki Housename')).open).toEqual([]); expect((await only('people', 'Kamala Housename')).open).toEqual([`/${chosen.slug}`])
    const everybody = await page({ layout: [{ blockType: 'people', mode: 'all' }] })
    expect((await only('people', 'Janaki Housename')).open).toEqual([`/${everybody.slug}`]); expect((await only('people', 'Kamala Housename')).open.sort()).toEqual([`/${chosen.slug}`, `/${everybody.slug}`].sort())
    expect((await only('people', 'Janaki Housename'))).toMatchObject({ id: here.id, says: expect.stringMatching(/^Your entry among the people of our house, with your name and your role\. Everybody can see it at /) })
  })
  it('an author on their articles, an answer in the file for assistants', async () => {
    const author = await make('authors', { name: 'Leela Authorname', credentials: 'Gemmologist' })
    expect((await only('authors', 'Leela Authorname')).open).toEqual([])
    const article = await make('journal', { title: 'On light', summary: 'About light.', directAnswer: 'Light is returned by the facets of a stone.', author: author.id, _status: 'published' })
    expect((await only('authors', 'Leela Authorname')).open).toEqual([`/journal/${article.slug}`])
    // A photograph can also stand in the middle of a text.
    const within = await picture({ peopleShown: 'Xenia Withinname' }), body = text('Look at this.')
    body.root.children.push({ type: 'upload', version: 3, format: '', id: 'one', relationTo: 'media', value: within.id, fields: null } as never)
    const pictured = await page({ layout: [{ blockType: 'richText', body }] })
    expect((await only('media', 'Xenia Withinname')).open).toEqual([`/${pictured.slug}`])
    await make('faqs', { question: 'Who is Malathi Answername?', answer: 'Somebody made up for a test.', category: 'About Nalini Categoryname', _status: 'published' })
    expect((await only('faqs', 'Malathi Answername')).open).toEqual(['/llms.txt'])
    expect(await only('faqs', 'Nalini Categoryname')).toMatchObject({ seen: false, open: ['/llms.txt'], says: 'A note with the answer to the question “Who is Malathi Answername?”, under “Category”. Only our staff can see it.' })
  })
  it('a photograph where it is shown, and its file while whoever has the address can open it', async () => {
    const m = await picture({ peopleShown: 'Omana Photoname', source: 'Padmini Sourcename' }, 'by-the-river.png')
    expect(await only('media', 'Omana Photoname')).toMatchObject({ open: [], notes: ['No page shows it, but whoever has the address of its file can open it.'], says: 'The photograph or film “by-the-river.webp”, with a note of who can be seen in it. No page shows it.' })
    const { slug } = await story({ brideName: 'Rohini Herself', hero: m.id })
    // The note is for staff, but whoever it names is in the picture, and that is what everybody sees.
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://house.test')
    expect(await only('media', 'Omana Photoname')).toMatchObject({ open: [`/brides/${slug}`], places: [{ name: 'People shown', seen: false }], notes: [],
      says: `The photograph or film “by-the-river.webp”. Everybody can see it at https://house.test/brides/${slug}. With it we keep a note of who can be seen in it, which no page shows.` })
    expect((await only('bridal-stories', 'Rohini Herself')).says).toBe(`The bridal story “A wedding ${n}”, with its pictures. Everybody can see it at https://house.test/brides/${slug}. With it we keep the signed consent paper, which no page shows.`)
    await change('media', m.id, { consentPaper: paper.id, location: 'Fort Kochi' })
    expect((await only('media', 'Omana Photoname')).says).toMatch(/ With it we keep a note of who can be seen in it, a note of where it was taken and the signed consent paper, which no page shows\.$/)
    // Whoever took it is not in it. They do not hear what it is called, which can be a name, nor of the paper of those who are.
    expect(await only('media', 'Padmini Sourcename')).toMatchObject({ mentions: true, seen: false, open: [`/brides/${slug}`], places: [{ seen: false }], careful: 'What you typed stands only under “Photographer or source”, so this may be about somebody else. Do not delete it for this person alone.',
      says: 'A note with a photograph or film, under “Photographer or source”. Only our staff can see it. [If it is about them, add its title, its address and what we keep with it.]' })
    // A portrait stands where the person does.
    const face = await picture({ peopleShown: 'Rukmini Facename' }), person = await make('people', { name: 'R.', role: 'Setter', portrait: face.id })
    const where = await page({ layout: [{ blockType: 'people', mode: 'manual', people: [person.id] }] })
    expect((await only('media', 'Rukmini Facename')).open).toContain(`/${where.slug}`)
    // The name of its file stands in its address, so it is in every page that shows the picture. The site keeps it as WebP.
    const named = await picture({}, 'savithri-filename.png'), there = await story({ hero: named.id })
    expect(await only('media', 'Savithri Filename')).toMatchObject({ open: [`/brides/${there.slug}`], places: expect.arrayContaining([{ name: 'Filename', text: 'savithri-filename.webp', seen: true }]) })
    // Somebody in an original is also in what was made from it, and somebody in a poster frame is seen where the film is.
    const original = await picture({ peopleShown: 'Tara Originalname' }), owner = { ...(await payload.find({ collection: 'users', where: { role: { equals: 'owner' } } })).docs[0], collection: 'users' }
    const made = await make('media', { alt: 'A ring', provenance: 'ai-extended', sourceOriginal: original.id, aiTool: 'A tool', aiNote: 'More air above.', approved: true }, { ...file(), user: owner })
    const shown = await story({ hero: made.id, consent: { confirmed: true, document: paper.id, coversAi: true } })
    expect((await only('media', 'Tara Originalname')).open).toEqual([`/brides/${shown.slug}`])
    await change('media', made.id, { withheld: true })
    expect((await only('media', 'Tara Originalname')).open).toEqual([])
    await change('media', made.id, { withheld: false })
    await change('media', original.id, { rightsExpire: '2026-01-01' })
    expect(await only('media', 'Tara Originalname')).toMatchObject({ open: [], notes: ['It may not be shown at present. Only staff can see it.'] })
    await change('media', m.id, { withheld: true })
    expect(await only('media', 'Omana Photoname')).toMatchObject({ open: [], notes: ['It was taken off the site. Only staff can see it.'] })
  })
  it('the title of a film, which search engines are told, and what is said in it, but not the title of a photograph, and what an empty frame says of itself', async () => {
    const still = await picture({ title: 'With Yamuna Titlename' }), film = readFileSync(new URL('../film.mp4', import.meta.url))
    const moving = await make('media', { ...details, title: 'With Zarina Filmname', poster: still.id }, { file: { data: film, mimetype: 'video/mp4', name: 'a-film.mp4', size: film.length } })
    const { slug } = await page({ layout: [{ blockType: 'gallery', items: [{ item: still.id }, { item: moving.id }] }, { blockType: 'embed', url: 'https://films.test/1', title: 'Varsha Framename at the bench' }] })
    expect(await only('media', 'Zarina Filmname')).toMatchObject({ open: [`/${slug}`], places: [{ name: 'Title', seen: true }] })
    expect(await only('media', 'Yamuna Titlename')).toMatchObject({ seen: false, open: [`/${slug}`], places: [{ name: 'Title', seen: false }] })
    await change('media', moving.id, { captions: 'WEBVTT\n\n00:00.100 --> 00:00.900\nQuincy Captionname closes the clasp.\n' })
    expect(await only('media', 'Quincy Captionname')).toMatchObject({ open: [`/${slug}`], places: [{ name: 'Captions (film only)', seen: true }] })
    // Nothing of another website is shown yet, but the title is in the page, for whoever has it read out.
    expect(await only('pages', 'Varsha Framename')).toMatchObject({ open: [`/${slug}`], places: [{ seen: true }] })
  })
  it('no page leads to a paper, but whoever has its address may be able to open it', async () => {
    await make('documents', { title: 'Of a client', kind: 'Consent' }, file('consent-saraswathi-papername.png'))
    const e = await only('documents', 'Saraswathi Papername')
    expect(e).toMatchObject({ open: [], places: [{ name: 'Filename', text: 'consent-saraswathi-papername.png' }] })
    // On this computer it lies in a folder, which is no store at all.
    expect(e.notes).toEqual([])
    const open = /^No page leads to it, but it lies in the open file store: whoever has the exact address of the file can open it\.$/
    vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'vercel_blob_rw_openstore_abc')
    expect((await only('documents', 'Saraswathi Papername')).notes).toEqual([expect.stringMatching(open)])
    // A locked store that came later changes nothing about a paper that lies in the open one.
    vi.stubEnv('PAPERS_READ_WRITE_TOKEN', 'vercel_blob_rw_lockedstore_abc')
    expect((await only('documents', 'Saraswathi Papername')).notes).toEqual([expect.stringMatching(open)])
    await sql(`UPDATE documents SET prefix = 'locked/11111111-1111-4111-8111-111111111111' WHERE id = $1`, [e.id])
    expect((await only('documents', 'Saraswathi Papername')).notes).toEqual([])
    await sql(`UPDATE documents SET prefix = NULL WHERE id = $1`, [e.id])
  })
  it('a notice, on its days alone, and an address that holds a name, which is said once', async () => {
    await payload.updateGlobal({ slug: 'announcements', data: { items: [{ text: 'Closed for the wedding of Wahida Noticename.' }] } as never })
    expect(await only('announcements', 'Wahida Noticename')).toMatchObject({ open: ['/'], places: [{ seen: true }] })
    // Neither the notices nor the settings are a page. What visitors do not see there is told as it is, and not with an address.
    await payload.updateGlobal({ slug: 'announcements', data: { items: [{ text: 'Closed for the wedding of Wahida Noticename.', until: '2026-01-01T00:00:00.000Z' }] } as never })
    expect(await only('announcements', 'Wahida Noticename')).toMatchObject({ open: [], notes: [], places: [{ seen: false }] })
    await story({ title: 'Uma Slugname' })
    expect((await only('bridal-stories', 'Uma Slugname')).places.map((p) => p.name)).toEqual(['Title', 'Address'])
  })
  it('an old address that was a name', async () => {
    const { id } = await story({ title: 'Tulasi Addressname' })
    await change('bridal-stories', id, { title: 'In spring', slug: 'in-spring' })
    expect(await only('redirects', 'Tulasi Addressname')).toMatchObject({ seen: true, open: ['/brides/tulasi-addressname'] })
    // The entry on the page is the version in which she stands. The answer calls the story what it is called now.
    expect(await only('bridal-stories', 'Tulasi Addressname')).toMatchObject({ title: 'Tulasi Addressname', open: ['/brides/in-spring'], says: expect.stringMatching(/^The bridal story “In spring”\. Everybody can see it at \S*\/brides\/in-spring\. /) })
    await make('redirects', { from: '/old-page', gone: true, note: 'Asked for by Lalitha Notename.' })
    expect(await only('redirects', 'Lalitha Notename')).toMatchObject({ open: [], notes: [], says: 'A note with an old address of our website, under “Note”. Only our staff can see it.' })
  })
  it('an entry is called what its list calls it, never by its number alone', async () => {
    const put = (collection: 'redirects' | 'problems' | 'leftovers' | 'users', data: object) => payload.db.create({ collection, data: data as never })
    await put('redirects', { from: '/brides/unniarcha-headingname', to: '/brides' })
    await put('problems', { page: '/brides/[slug]', message: 'Unniarcha Headingname could not be read', times: 1 })
    await put('leftovers', { path: 'media/unniarcha-headingname.webp', library: 'media', tries: 1 })
    await put('users', { email: 'unniarcha.headingname@test.invalid', role: 'contributor' })
    expect((await look('Unniarcha Headingname', 'owner')).lists.map((l) => [l.list, l.entries.map((e) => e.title)])).toEqual([
      ['users', ['unniarcha.headingname@test.invalid']], ['redirects', ['/brides/unniarcha-headingname']], ['problems', ['/brides/[slug]']], ['leftovers', ['media/unniarcha-headingname.webp']],
    ])
  })
  it('who answers complaints stands in the mails of the site, on no page, and who is warned stands nowhere', async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: { name: 'The house', complaints: { name: 'Usha Complaintname', phone: '0484 0000000', email: 'complaints@test.invalid' } } as never })
    expect(await only('site-settings', 'Usha Complaintname')).toMatchObject({ open: [], notes: [], places: [{ name: 'Who answers complaints, Name', seen: false }], says: 'A note with the list of settings of our website, under “Who answers complaints, Name”. Only our staff can see it.' })
    expect((await look('Usha Complaintname')).contact).toBe('Usha Complaintname, 0484 0000000, complaints@test.invalid')
    // With the designation there is a page for complaints, and with the legal name one about the seller as well.
    await payload.updateGlobal({ slug: 'site-settings', data: { complaints: { name: 'Usha Complaintname', title: 'Manager', phone: '0484 0000000', email: 'complaints@test.invalid' } } as never })
    expect(await only('site-settings', 'Usha Complaintname')).toMatchObject({ open: ['/complaints'], places: [{ seen: true }], says: 'The list of settings of our website. Everybody can see it at /complaints.' })
    expect(await only('site-settings', 'complaints@test.invalid')).toMatchObject({ open: [], places: [{ seen: false }] })
    await payload.updateGlobal({ slug: 'selling', data: { legalName: 'Test House', checkedBy: 'Usha Complaintname', alertsTo: ['gowri.alarmname@mail.test'] } as never })
    expect(await only('site-settings', 'complaints@test.invalid')).toMatchObject({ open: ['/who-you-buy-from'], places: [{ seen: true }] })
    expect(await only('selling', 'Usha Complaintname')).toMatchObject({ open: ['/who-you-buy-from'], places: [{ name: 'Checked by', seen: true }] })
    expect(await only('selling', 'gowri.alarmname@mail.test')).toMatchObject({ open: [], places: [{ seen: false }] })
    await payload.updateGlobal({ slug: 'selling', data: { legalName: null, checkedBy: null, alertsTo: [] } as never })
    await payload.updateGlobal({ slug: 'gold-rate', data: { warnTo: 'viji.warnname@mail.test' } as never })
    expect(await only('gold-rate', 'viji.warnname@mail.test')).toMatchObject({ open: [], notes: [], places: [{ name: 'Send warnings to', seen: false }], says: 'The address to which warnings about the gold rate go.' })
    await payload.updateGlobal({ slug: 'verification', data: { mailTo: 'viji.toldname@mail.test' } as never })
    expect(await only('verification', 'viji.toldname@mail.test')).toMatchObject({ open: [], notes: [], places: [{ name: 'Send the result to', seen: false }], says: 'The settings and the last report of the nightly check of our website.' })
  })
})

describe('what is found', () => {
  it('a number in every way it was written, and an address, are enough by themselves', async () => {
    const request = await make('enquiries', { name: 'Vasantha First', phone: PHONE, email: MAIL, message: 'A ring for my sister.\nCall me after six.' })
    const noted = await make('enquiries', { name: 'Vasantha First', phone: '+919000000002', notes: 'Her brother has 098470-00001.' })
    const other = await make('enquiries', { name: 'Vasantha First', phone: '+919000000003' })
    const byNumber = all(await look('98470 00001'))
    expect(byNumber.map((e) => [e.id, e.sure]).sort()).toEqual([[request.id, true], [noted.id, false]].sort())
    expect(all(await look('ZUBEIDA@test.invalid')).filter((e) => e.list === 'enquiries').map((e) => e.id)).toEqual([request.id])
    // A name alone does not say that it is the same person.
    expect(all(await look('Vasantha First')).map((e) => [e.id, e.sure])).toEqual([[other.id, false], [noted.id, false], [request.id, false]])
    expect(all(await look('Vasantha First, 98470 00001')).map((e) => [e.id, e.sure])).toEqual([[noted.id, false], [request.id, true], [other.id, false]])
    const e = byNumber.find((x) => x.id === request.id)!
    expect(e).toMatchObject({ list: 'enquiries', name: 'Vasantha First', href: `/admin/collections/enquiries/${request.id}`, open: [], places: [{ name: 'Phone', text: PHONE }] })
    // Two people can have the same name, and two requests of one day the same boxes. The moment and the number tell them apart.
    expect(e.about).toBe(`Sent on ${momentInWords(String(request.createdAt))} with the number +91 98470 00001.`)
    expect(e.says).toBe(`Your request of ${momentInWords(String(request.createdAt))}, with your name, your phone number, your e-mail address and your message.`)
    // What the site has added by itself is told as well.
    await make('enquiries', { name: 'Urmila Oddname', phone: PHONE, doubt: 'It was sent within two seconds.', sender: 'a-code' })
    expect((await only('enquiries', 'Urmila Oddname')).says).toMatch(/, with your name, your phone number, a code made from your internet address and a remark about how it was sent\.$/)
  })
  it('somebody who only stands in the request of somebody else is not taken for them', async () => {
    const sister = await make('enquiries', { name: 'Vasantha Sister', phone: '+919000000005', rightPhone: '+919000000006', message: 'My brother Bhaskaran will call.', notes: 'He has 98222 22222 and bhaskaran@test.invalid.' }), when = momentInWords(String(sister.createdAt))
    const mentioned = { id: sister.id, sure: false, mentions: true, says: `A request of ${when} that mentions you, under “Notes for staff”.`, careful: 'What you typed stands only under “Notes for staff”, so this may be about somebody else. Do not delete it for this person alone.' }
    for (const typed of ['98222 22222', 'bhaskaran@test.invalid', 'Bhaskaran, 98222 22222']) { const e = await only('enquiries', typed); expect(e, typed).toMatchObject({ ...mentioned, ...(typed.startsWith('B') ? { says: `A request of ${when} that mentions you, under “Notes for staff” and “Message”.`, careful: expect.stringContaining('only under “Notes for staff” and “Message”') } : {}) }); expect(e.name, typed).toBeUndefined() }
    // The number that was sent was wrong, so it is somebody else's. The right one is hers.
    expect(await only('enquiries', '90000 00005')).toMatchObject({ sure: false, mentions: true, about: `Sent on ${when} with the number +91 90000 00005. The right number is +91 90000 00006.`, says: `A request of ${when} that mentions you, under “Phone”.` })
    expect(await only('enquiries', '90000 00006')).toMatchObject({ sure: true, mentions: false, careful: null, name: 'Vasantha Sister', says: expect.stringMatching(/^Your request of /) })
    await make('authors', { name: 'Janaki Writer', credentials: 'Gemmologist', biography: 'She learnt from Gopalan Teacher.' })
    expect(await only('authors', 'Gopalan Teacher')).toMatchObject({ mentions: true, sure: false, says: 'An entry among the authors of our articles that mentions you, under “Biography”. Only our staff can see it.' })
    const elder = await make('people', { name: 'Janaki Elder', role: 'Setter', biography: 'She learnt from Gopalan Teacher.' }), { slug } = await page({ layout: [{ blockType: 'people', mode: 'manual', people: [elder.id] }] })
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://house.test')
    const mention = await only('people', 'Gopalan Teacher')
    expect(mention).toMatchObject({ mentions: true, sure: false, seen: true, says: expect.stringMatching(/^An entry among the people of our house that mentions you, under “Biography”\. Everybody can see it at /) }); expect(mention.says).toContain(`https://house.test/${slug}`)
    expect(await only('people', 'Janaki Elder')).toMatchObject({ mentions: false, name: 'Janaki Elder', says: expect.stringMatching(/^Your entry among the people of our house, with your name, your role and a text about you\. Everybody can see it at /) })
  })
  it('nor is somebody who is only named in the story or the quote of others, and they do not hear whose it is', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://house.test')
    const { id, slug } = await story({ title: 'Devika and Arun', brideName: 'Devika', consent: { confirmed: true, document: paper.id, notes: 'Signed by her father, 98470 11223' }, credits: [{ role: 'Photographs', name: 'Suresh Lensname' }] })
    const at = `Everybody can see it at https://house.test/brides/${slug}.`, whose = ' [If it is about them, add its title, its address and what we keep with it.]'
    expect(await only('bridal-stories', 'Suresh Lensname')).toMatchObject({ mentions: true, sure: false, careful: 'What you typed stands only under “Credits, row 1, Name”, so this may be about somebody else. Do not delete it for this person alone.', says: `A bridal story that mentions you, under “Credits, row 1, Name”. ${at}${whose}` })
    // What belongs to the story is told to the bride, also when her whole name stands nowhere, and to whoever has signed.
    for (const [typed, sure] of [['Devika', false], ['Devika Lensname', false], ['98470 11223', true], ['Devika Otherwise 98470 11223', true]] as const)
      expect(await only('bridal-stories', typed), typed).toMatchObject({ mentions: false, sure, careful: null, says: `The bridal story “Devika and Arun”. ${at} With it we keep the signed consent paper and our notes about the consent, which no page shows.` })
    await change('bridal-stories', id, { _status: 'draft' })
    expect((await only('bridal-stories', 'Suresh Lensname')).says).toBe(`A bridal story that mentions you, under “Credits, row 1, Name”, with an earlier version of it. Only our staff can see it.${whose}`)
    const kept = await make('case-studies', { title: 'For Ramesh Clientname', brief: text('The stones were set by Rajan Settername.'), consent: { confirmed: true, document: paper.id }, _status: 'published' })
    expect((await only('case-studies', 'Rajan Settername')).says).toBe(`The story of a commission that mentions you, under “The client’s brief”. Everybody can see it at https://house.test/bespoke/${kept.slug}.${whose}`)
    // Whoever is named all over a story hears of three places, and that there are more.
    const often = await story({ title: 'By the river', layout: Array.from({ length: 6 }, () => ({ blockType: 'richText', body: text('With Lakshmi Oftenname.') })) }), boxes = [1, 2, 3].map((i) => `“Content, section ${i} (Text), Body”`).join(', ')
    expect(await only('bridal-stories', 'Lakshmi Oftenname')).toMatchObject({ careful: expect.stringContaining(`only under ${boxes} and 3 more boxes, so`), says: `A bridal story that mentions you, under ${boxes} and 3 more boxes. Everybody can see it at https://house.test/brides/${often.slug}.${whose}` })
    await make('testimonials', { source: 'Meera Quotingname', text: 'Rajan Settername was kind.', consentConfirmed: true })
    expect((await only('testimonials', 'Rajan Settername')).says).toBe('A quote about our house that mentions you, under “Text or excerpt”. Only our staff can see it.')
    expect((await only('testimonials', 'Meera Quotingname')).says).toBe('What “Meera Quotingname” has said about our house. Only our staff can see it.')
  })
  it('a family shares a number: with another name than the one that was typed nothing is ticked, and the answer greets nobody', async () => {
    await make('enquiries', { name: 'Suresh Familyname', phone: '+919000000007' })
    const e = await only('enquiries', 'Anitha Familyname, 90000 00007')
    expect(e).toMatchObject({ sure: false, mentions: false, careful: 'The name is not the one you typed. A family can share a number or an address, so make sure before you tick this.' }); expect(e.name).toBeUndefined()
    for (const typed of ['90000 00007', 'Suresh, 90000 00007']) expect(await only('enquiries', typed), typed).toMatchObject({ sure: true, name: 'Suresh Familyname', careful: null })
  })
  it('a part of a number may be anybody’s, and a number from another country with the same end is another one', async () => {
    const [kuwait, qatar, kochi, calicut] = [await make('enquiries', { name: 'In Kuwait', phone: '+96555123499' }), await make('enquiries', { name: 'In Qatar', phone: '+97455123499' }), await make('enquiries', { name: 'In Kochi', phone: '+914842345699' }), await make('enquiries', { name: 'In Calicut', phone: '+914952345699' })]
    const ids = async (typed: string) => all(await look(typed)).map((e) => [e.id, e.sure])
    expect(await ids('+974 5512 3499')).toEqual([[qatar.id, true], [kuwait.id, false]])
    expect(await ids('0484 234 5699')).toEqual([[kochi.id, true], [calicut.id, false]])
    expect(await ids('2345699')).toEqual([[calicut.id, false], [kochi.id, false]])
    expect(await ids('484234')).toEqual([[kochi.id, false]])
  })
  it('somebody who has bought, with what the order holds of them, and when it goes', async () => {
    const at = '2026-12-25T09:00:00.000Z', row = (x: object) => ({ ...orderFor(1, { title: `${++n}, Lotus ring`, buyerName: 'Kamala Ordername', buyerEmail: 'kamala.ordername@mail.test', buyerPhone: '98470 11223', phoneClean: '919847011223', recipientName: 'Ravi Receivername', addressLine: '12 Rose Street', placedAt: at, ...x } as never), piece: null, holdsPiece: `${9000 + ++n}` })
    const bought = await make('orders', row({ state: 'delivered', number: 'KD-2627-9001', paymentId: 'pay_look_1', paidAt: at, deliveredAt: at, panTail: '234F' }))
    const line = await make('order-events', { order: bought.id, at, kind: 'note', what: 'note', text: 'Kamala Ordername has called.', byWhom: 'The editor' })
    const told = await make('complaints', { name: 'Kamala Ordername', phone: '+91 98470 11223', text: 'The box came open.' })
    const found = all(await look('Kamala Ordername'))
    expect(found.map((e) => [e.list, e.id, e.mentions])).toEqual([['orders', bought.id, false], ['order-events', line.id, false], ['complaints', told.id, false]])
    expect(found[0].says).toMatch(/^Your order of .*, with your name, your phone number, your e-mail address, the address it goes to, who receives it, .*your PAN, and your date of birth until the PAN has been checked, the number of your payment.*\. We delete it on 1 April 2034, when the tax law no longer asks for its papers\.$/)
    expect(found[0].about).toMatch(/^Made on 25 December 2026 at 2:30 pm for Kamala Ordername with the number \+91 98470 11223\.$/)
    expect(found[1].says).toBe('Lines about what has happened to orders and complaints.')
    expect(found[2].says).toMatch(/^Your complaint of .* We delete it 3 years after it is settled\.$/)
    // Whoever only receives the piece is mentioned, and the order is not taken for theirs.
    expect(all(await look('Ravi Receivername'))).toMatchObject([{ list: 'orders', mentions: true, sure: false }])
    // What nobody can read is not searched, and does not come along.
    expect(all(await look(String((await sql('SELECT token FROM orders WHERE id = $1', [bought.id]))[0].token)))).toEqual([])
    const waits = await make('orders', row({ state: 'awaiting', buyerName: 'Kamala Waitingname' }))
    // From 13 May 2027 the rules on personal data ask to keep it for a year.
    const days = Date.now() < Date.parse('2027-05-13T00:00:00+05:30') ? 7 : 365
    expect((await only('orders', 'Kamala Waitingname')).says).toMatch(new RegExp(`We delete it ${days} days after it has ended, if nothing is paid for it\\.$`))
    await sql('DELETE FROM order_events'); await sql('DELETE FROM complaints'); await sql('DELETE FROM orders WHERE id IN ($1, $2)', [bought.id, waits.id])
  })
  it('a request goes by itself once the house has said after how many months', async () => {
    const { id } = await make('enquiries', { name: 'Mohana Monthname', phone: '+919000000077' })
    expect((await only('enquiries', 'Mohana Monthname')).goes).toBe(false)
    await payload.updateGlobal({ slug: 'selling', data: { enquiryMonths: 13 } as never })
    expect(await only('enquiries', 'Mohana Monthname')).toMatchObject({ id, goes: true, says: expect.stringMatching(/We delete it 13 months after our last contact about it\.$/) })
    await payload.updateGlobal({ slug: 'selling', data: { enquiryMonths: null } as never })
  })
  it('what the answer says of the boutique is true, whoever has chosen it', async () => {
    const shop = await make('boutiques', { name: 'A boutique for a test', locality: 'Kochi', streetAddress: 'Somewhere 1', _status: 'draft' }, { draft: true })
    await make('enquiries', { name: 'Remani Boutiquename', phone: '+919000000008', boutique: shop.id, boutiqueChoice: 'kochi' })
    expect((await only('enquiries', 'Remani Boutiquename')).says).toMatch(/, with your name, your phone number and the boutique it is for\.$/)
  })
  it('a request whose day is today goes in the night that follows, and none is promised for a day that has passed', async () => {
    const day = (days: number) => `${indiaDate(new Date(Date.now() + days * 86_400_000))}T12:00:00.000Z`
    const marked = async (name: string, days: number) => { const { id } = await make('enquiries', { name, phone: '+919000000009', doNotUse: true }); await payload.db.updateOne({ collection: 'enquiries', id, data: { goesOn: day(days) } as never }) }
    await marked('Padma Todayname', 0); await marked('Lekha Pastname', -40)
    expect(await only('enquiries', 'Padma Todayname')).toMatchObject({ goes: true, notes: [`It is not used any more, and is deleted for good on ${dayInWords(day(1))}.`], says: expect.stringMatching(new RegExp(` We delete it on ${dayInWords(day(1))}\\.$`)) })
    const past = await only('enquiries', 'Lekha Pastname')
    expect(past).toMatchObject({ goes: false, notes: [`It is not used any more. It should have been deleted on ${dayInWords(day(-40))}, and that did not work. The site tries again every night.`] })
    expect(past.says).not.toMatch(/delete/)
  })
  it('a request that is not used any more, with the day on which it goes, and one with the right name', async () => {
    const soon = new Date(Date.now() + 3 * 86_400_000), goes = dayInWords(soon.toISOString())
    await make('enquiries', { name: 'Wrong Name', rightName: 'Yamuna Rightname', phone: PHONE, notes: 'Called.', doNotUse: true, goesOn: soon.toISOString() })
    const e = await only('enquiries', 'Yamuna Rightname')
    expect(e).toMatchObject({ name: 'Yamuna Rightname', goes: true, places: [{ name: 'Right name' }] })
    expect(e.notes).toEqual([`It is not used any more, and is deleted for good on ${goes}.`])
    expect(e.says).toMatch(new RegExp(`, with your name, your phone number and our notes about it\\. We delete it on ${goes}\\.$`))
    await make('enquiries', { name: 'Zeenath Dayless', phone: PHONE, doNotUse: true })
    expect(await only('enquiries', 'Zeenath Dayless')).toMatchObject({ goes: false, notes: ['It is not used any more. No day is set on which it is deleted.'] })
  })
  it('words in several boxes of one entry together, the newest entry first, and long texts by the passage that counts', async () => {
    const long = `${'A sentence before it. '.repeat(30)}She came with Ambika of the Longname family. ${'A sentence after it. '.repeat(30)}`
    const { id } = await make('enquiries', { name: 'Somebody', phone: PHONE, message: long })
    const e = await only('enquiries', 'Ambika Longname')
    expect(e.id).toBe(id)
    expect(e.places[0].text).toMatch(/^….*Ambika of the Longname family.*…$/); expect(e.places[0].text.length).toBeLessThan(200)
    await make('enquiries', { name: 'Ambika', phone: PHONE, notes: 'Of the other family.' })
    expect(all(await look('Ambika Longname'))).toHaveLength(1)
    // Two halves of a number in two boxes are no number, although one box stands right behind the other.
    await make('enquiries', { name: 'Halves', phone: PHONE, message: 'My old one began with 90000', context: '99998 is the end of it' })
    expect(all(await look('90000 99998'))).toEqual([])
  })
  it('no more than fifty of one list are opened, and how many there are is said', async () => {
    await sql(`INSERT INTO enquiries (name, phone, status, created_at, updated_at) SELECT 'Manyperson Test', '+919000000004', 'new', now() - n * interval '1 minute', now() FROM generate_series(1, 60) AS n`)
    const { lists } = await look('Manyperson')
    expect(lists).toMatchObject([{ list: 'enquiries', name: 'Enquiries', href: '/admin/collections/enquiries', count: 60, closed: 0, rest: 10 }]); expect(lists[0].entries).toHaveLength(50)
    await sql(`DELETE FROM enquiries WHERE name = 'Manyperson Test'`)
  })
  it('all but what somebody deletes while the site looks', async () => {
    const gone = await make('enquiries', { name: 'Kunjulakshmi Gonename', phone: PHONE }), stays = await make('enquiries', { name: 'Kunjulakshmi Gonename', phone: PHONE })
    const find = payload.find.bind(payload)
    vi.spyOn(payload, 'find').mockImplementation((async (a: Parameters<typeof find>[0]) => { if (a.collection === 'enquiries') await payload.db.deleteMany({ collection: 'enquiries', where: { id: { equals: gone.id } } }); return find(a) }) as never)
    expect(all(await look('Kunjulakshmi Gonename')).map((e) => e.id)).toEqual([stays.id])
  })
  it('somebody of the house who stands in seventy thousand lines of the record', async () => {
    // One question to the database takes 65,535 values at most.
    await sql(`INSERT INTO audit_log (at, user_email, action, title, created_at, updated_at) SELECT now(), 'keerthana@test.invalid', 'changed', 'Page ' || n, now(), now() FROM generate_series(1, 70000) AS n`)
    try {
      for (const [who, closed, shown] of [['owner', 0, 50], ['editor', 70000, 0]] as const) {
        const { lists } = await look('keerthana@test.invalid', who)
        // One line of the answer speaks for all of them, so it has no gap for those that are not shown.
        expect(lists.map((l) => [l.list, l.count, l.closed, l.entries.length, l.rest])).toEqual([['audit-log', 70000, closed, shown, 0]])
        expect(new Set(lists[0].entries.map((e) => `${e.once} ${e.says}`)).size).toBe(shown ? 1 : 0)
      }
    } finally { await sql(`DELETE FROM audit_log WHERE user_email = 'keerthana@test.invalid'`) }
  })
  it('an editor hears that there is more in what only the owner can open, and no word of it', async () => {
    // Straight into the tables: what the record notes by itself about a colleague is not looked at here.
    const colleague = await payload.db.create({ collection: 'users', data: { name: 'Bhanu Colleague', email: 'bhanu@test.invalid', role: 'contributor' } })
    await payload.db.create({ collection: 'audit-log', data: { at: new Date().toISOString(), action: 'created', area: 'users', document: String(colleague.id), title: 'Bhanu Colleague', userEmail: 'owner@test.invalid' } })
    const mine = (await look('Bhanu Colleague', 'editor')).lists, owners = (await look('Bhanu Colleague', 'owner')).lists
    expect(mine.map((l) => [l.list, l.count, l.closed, l.entries.length])).toEqual([['users', 1, 1, 0], ['audit-log', 1, 1, 0]])
    expect(JSON.stringify(mine)).not.toMatch(/bhanu/i)
    expect(owners.map((l) => [l.list, l.count, l.closed])).toEqual([['users', 1, 0], ['audit-log', 1, 0]])
    expect(owners[0].entries[0]).toMatchObject({ id: colleague.id, says: 'Your account for our website and what signing in needs, with your name, your e-mail address and your role.' })
    expect(JSON.stringify(owners)).not.toMatch(/salt|hash|sessions/)
    // The same for a setting, should there ever be one that is for the owner alone.
    await payload.updateGlobal({ slug: 'banned-vocabulary', data: { terms: [{ term: 'Chitra Wordname' }] } })
    vi.spyOn(payload.config.globals.find((g) => g.slug === 'banned-vocabulary')!.access, 'read').mockImplementation(({ req }) => (req.user as { role?: string } | null)?.role === 'owner')
    expect((await look('Chitra Wordname', 'editor')).lists).toMatchObject([{ list: 'banned-vocabulary', count: 1, closed: 1, entries: [] }])
    expect((await look('Chitra Wordname', 'owner')).lists).toMatchObject([{ list: 'banned-vocabulary', count: 1, closed: 0, entries: [{ sure: false }] }])
  })
  it('a word that the page builder uses itself is no person', async () => {
    const { id } = await page({ title: 'Quiet', layout: [{ blockType: 'richText', body: text('Quiet words.') }, { blockType: 'people', mode: 'manual', people: [] }, { blockType: 'gallery', style: 'grid' }] })
    // Parts of "normal", "paragraph", "richText", "children", "manual" and "alignment", and the names of a section and its choices.
    for (const typed of ['Norma', 'Para', 'Rich', 'Child', 'Manu', 'Ali', 'Grid', 'Richtext', 'Gallery', 'Paragraph']) expect(all(await look(typed)).filter((e) => e.list === 'pages' && e.id === id), typed).toEqual([])
    for (const b of blocks) await payload.db.create({ collection: 'pages', data: { layout: [{ blockType: b.slug }], title: 'Every section' } })
    const words = [...new Set(JSON.stringify(blocks.map((b) => [b.slug, boxesOf([]), optionsOf(b.fields as Field[])])).match(/[A-Za-z]{4,}/g))]
    expect(words.length).toBeGreaterThan(40)
    for (const b of blocks) for (const [box, value] of optionsOf(b.fields as Field[])) await payload.db.create({ collection: 'pages', data: { title: 'Every choice', layout: [{ blockType: b.slug, [box]: value }] } })
    for (const word of words) expect(all(await look(word)).filter((e) => /^Every /.test(e.title)), word).toEqual([])
    // In the raw text of a section a line break is two letters more: before a name, and between the halves of a number.
    await page({ title: 'Loud', layout: [{ blockType: 'richText', body: text('Norma was here.\nAli too, at 90000 \n 77777.') }] })
    await page({ title: 'Broken', layout: [{ blockType: 'richText', body: text('With Unni\nKrishnan.') }] })
    expect(all(await look('Unnikrishnan')).map((e) => e.title)).toEqual(['Broken'])
    for (const typed of ['Norma', 'Ali', '90000 77777']) expect(all(await look(typed)).filter((e) => e.list === 'pages').map((e) => [e.title, e.places.map((p) => p.text)]), typed).toEqual([['Loud', ['Norma was here. Ali too, at 90000 77777.']]])
  }, 240_000)
  it('the database reads a pattern as this program does', async () => {
    const typed = ['Anita Test', 'Anu', 'José', 'അനു', '98470 86990', '1112251', 'anita.t+x%y@example.com', 'House 12345', "o'neil@example.com", 'anita-m_test@ex-ample.com', 'Strauß', 'İpek', '(0484) 111-2251', 'Unnikrishnan', "D'Souza", 'Dsouza', '984708', '+974 5512 3456', 'Søren', 'കുമാർ', 'കുമാര്\u200d', 'സീത', 'ഗൗരി', 'തോമസ്', 'ആന്റണി', 'ഉണ്ണികൃഷ്ണൻ', 'x'.repeat(30), 'abcdefghijklmnopqrstuvwxyz']
    const boxes = ['ANITA test', 'anu-raj', 'January', 'Ánu', 'Jose\u0301', 'JOSÉ', 'അനു', 'അനുപമ', '+91 (0)98470-86990', '൯൮൪൭൦ ൮൬൯൯൦', '98470869901', '0484 111 2251', 'Anita.T+x%y@EXAMPLE.com.', 'anita.t+x%y@example.com.au', 'xanita.t+x%y@example.com', 'anita.t@example.com', 'ANITA.T+a.b-c@example.com', 'x+anita.t@example.com', '9123456', '12345', 'a\nAnu\tb', "O'Neil@example.com", '“Anu”', 'ANITA-M_TEST@ex-ample.com', 'anita-m_test@ex-ample.com.', 'x-anita-m_test@ex-ample.com', 'anita-m_test@ex-ample.com-pany', 'STRAUSS', 'Strauß', 'strauss', 'ipek', 'İPEK', 'i\u0307pek', 'ſtrauß', 'Unni Krishnan', 'unni\nkrishnan', 'unni - . krishnan', 'Kumar and', 'D’Souza', "d'souza", '98470\u201386990', '98470\u201186990', '+97455123456', '5512 3456', 'Soren', 'SØREN', 'കുമാര്\u200d', 'കുമാർ', 'കുമാറിന്റെ', 'സീതയുടെ', 'പ്രസീത', 'ഗൌരി', 'ഗൗരി'.normalize('NFD'), 'തോമസ്'.normalize('NFD'), 'ആൻറണി', 'ആൻ്റണി', 'ഉണ്ണി കൃഷ്ണന്റെ', 'x '.repeat(30), 'a-b-c-d-e-f-g-h-i-j-k-l-m-n-o-p-q-r-s-t-u-v-w-x-y-z']
    for (const t of typed) {
      const { patterns, first } = finder(understood(t) as Sought), within = (p: string, b: string) => new RegExp(p).test(b)
      for (const p of [...patterns, first]) for (const box of boxes) expect((await sql('SELECT $1::text ~ $2::text AS yes', [box, p]))[0].yes, `${t} in ${box}`).toBe(within(p, box))
      // What the quick look passes over is never asked for again.
      for (const box of boxes) if (patterns.some((p) => within(p, box))) expect(within(first, box), `the beginning of ${t} in ${box}`).toBe(true)
    }
  })
})

/** The choices a section offers, with the box they belong to. */
function optionsOf(fields: Field[]): [string, string][] {
  return fields.flatMap((f): [string, string][] => ('options' in f && Array.isArray(f.options) ? f.options.map((o) => [f.name, typeof o === 'string' ? o : o.value] as [string, string]) : 'fields' in f && f.type !== 'array' ? optionsOf(f.fields) : []))
}

describe('what stays of a look', () => {
  it('is one line each time, which does not say besides that somebody has read the list of requests', async () => {
    const asked = await make('enquiries', { name: 'Parvathi Linetest', phone: '+919847055555' }), lines = async () => (await sql(`SELECT action, document FROM audit_log WHERE user_email = 'editor@test.invalid' AND action <> 'signed in' ORDER BY id`))
    const before = (await lines()).length
    expect((await only('enquiries', 'Parvathi Linetest', 'editor')).id).toBe(asked.id)
    await new Promise((done) => setTimeout(done, 300))
    expect((await lines()).slice(before)).toEqual([{ action: 'looked for a person', document: null }])
  })
  it('the record of changes keeps nobody’s name, so a request is found once and not again in the lines about it', async () => {
    const asked = await make('enquiries', { name: 'Yashoda Recordtest', phone: '+919847066666' })
    await change('enquiries', asked.id, { doNotUse: true })
    expect(all(await look('Yashoda Recordtest')).map((e) => e.list)).toEqual(['enquiries'])
  })
  it('is who made it and when, and nothing of what was typed, in the record, the database or the log', async () => {
    const said: string[] = [], keep = (...a: unknown[]) => { said.push(inspect(a, { depth: 8 })) }
    for (const level of ['info', 'warn', 'error', 'debug', 'trace', 'fatal'] as const) vi.spyOn(payload.logger, level).mockImplementation(keep as never)
    for (const level of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(keep)
    const before = Date.now()
    expect((await look('Quxandra Nowhereperson 90000 99999 quxandra@nowhere.invalid', 'editor')).lists).toEqual([])
    const [line] = (await payload.find({ collection: 'audit-log', sort: '-id', limit: 1, depth: 0 })).docs
    expect(line).toMatchObject({ userEmail: 'editor@test.invalid', action: 'looked for a person', area: 'enquiries' })
    expect(line.document ?? '').toBe(''); expect(Date.parse(line.at!)).toBeGreaterThanOrEqual(before - 1000)
    const left: string[] = []
    for (const { t } of await sql(`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public'`)) if ((await sql(`SELECT 1 FROM "${t}" r WHERE r::text ~* 'quxandra|nowhereperson|90000.?99999' LIMIT 1`)).length) left.push(t as string)
    expect(left).toEqual([])
    expect(said.join('\n')).not.toMatch(/quxandra|nowhereperson|90000.?99999/i)
  })
  it('without its line in the record no look is made', async () => {
    const create = payload.create.bind(payload)
    vi.spyOn(payload, 'create').mockImplementation(((a: { collection: string }) => (a.collection === 'audit-log' ? Promise.reject(new Error('no room')) : create(a as never))) as never)
    vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined)
    const asked = watched()
    const { status, json } = await send('owner', JSON.stringify({ typed: NAME }))
    expect([status, json.errors?.[0].message]).toEqual([500, 'This look could not be written into the record of changes, so it was not made. Please try again.'])
    expect(asked()).toBe(0); expect(json.lists).toBeUndefined()
  })
  it('one that breaks off shows nothing of itself, and the log says why without what was typed', async () => {
    const query = payload.db.pool.query.bind(payload.db.pool) as (...a: unknown[]) => Promise<unknown>, said: unknown[] = []
    vi.spyOn(payload.logger, 'error').mockImplementation(((...a: unknown[]) => { said.push(...a) }) as never)
    vi.spyOn(payload.db.pool, 'query').mockImplementation(((...a: unknown[]) => (looks(a) ? Promise.reject(Object.assign(new Error(`Query read timeout, asked for ${NAME}`), { code: '57014' })) : query(...a))) as never)
    const { status, json } = await send('owner', JSON.stringify({ typed: NAME }))
    expect([status, json.errors?.[0].message]).toEqual([503, 'The look could not be finished, so nothing of it is shown. Please try again in a few minutes.'])
    expect(json.lists).toBeUndefined()
    expect(inspect(said)).toContain('57014'); expect(inspect(said)).not.toContain('Zubeida')
  })
})

it('answers in a moment with 5,000 requests and 300 stories, one question after the other', async () => {
  await sql(`INSERT INTO enquiries (name, phone, email, message, notes, status, created_at, updated_at) SELECT md5(n::text), '+9190000' || lpad(n::text, 5, '0'), md5(n::text) || '@test.invalid', repeat(md5(n::text) || ' ', 12), repeat(md5((n + 1)::text) || ' ', 3), 'new', now() - n * interval '1 hour', now() FROM generate_series(1, 5000) AS n`)
  const section = `jsonb_build_object('blockType', 'richText', 'body', jsonb_build_object('root', jsonb_build_object('type', 'root', 'children', (SELECT jsonb_agg(jsonb_build_object('type', 'paragraph', 'children', jsonb_build_array(jsonb_build_object('type', 'text', 'mode', 'normal', 'text', repeat(md5((s.id * 100 + p)::text) || ' ', 12))))) FROM generate_series(1, 20) AS p))))`
  await sql(`INSERT INTO bridal_stories (title, slug, bride_name, layout, _status, created_at, updated_at) SELECT 'Filled ' || s.id, 'filled-' || s.id, md5(s.id::text), jsonb_build_array(${section}), 'published', now(), now() FROM generate_series(1, 300) AS s(id)`)
  await sql(`INSERT INTO _bridal_stories_v (parent_id, version_title, version_slug, version_bride_name, version_layout, version__status, latest, created_at, updated_at) SELECT b.id, b.title, b.slug, b.bride_name, b.layout, 'published', v = 10, now(), now() FROM bridal_stories b, generate_series(1, 10) AS v WHERE b.slug LIKE 'filled-%'`)
  // Where a photograph is shown is the longest way: everything that is published is read for it.
  const shown = await picture({ peopleShown: 'Ponnamma Lastname' })
  await story({ brideName: 'Ponnamma Lastname', hero: shown.id })
  // Far beyond the first versions: one question reads a thousand of them.
  const renamed = await story({ brideName: 'Quresha Beyondname' })
  await change('bridal-stories', renamed.id, { brideName: 'Q.' })
  await make('enquiries', { name: 'Ponnamma Lastname', phone: PHONE })
  const query = payload.db.pool.query.bind(payload.db.pool) as (...a: unknown[]) => Promise<unknown>
  let now = 0, most = 0, longest = 0
  vi.spyOn(payload.db.pool, 'query').mockImplementation((async (...a: unknown[]) => { most = Math.max(most, ++now); const at = Date.now(); try { return await query(...a) } finally { now--; longest = Math.max(longest, Date.now() - at) } }) as never)
  const at = Date.now(), found = all(await look('Ponnamma Lastname 98470 00009'))
  const took = Date.now() - at
  console.info(`One look over 5,000 requests, 300 stories and 3,000 versions took ${took} ms, its longest question ${longest} ms.`)
  // Each version is counted once, whichever question has read it.
  expect(found.map((e) => [e.list, e.open.length, e.notes])).toEqual([['enquiries', 0, []], ['bridal-stories', 1, []], ['media', 1, []]])
  expect(all(await look('Quresha Beyondname')).map((e) => e.id)).toEqual([renamed.id])
  expect(most).toBe(1)
  // On a machine that has nothing else to do it is well below one second. This one is shared.
  expect(took).toBeLessThan(6000); expect(longest).toBeLessThan(3000)
}, 240_000)
