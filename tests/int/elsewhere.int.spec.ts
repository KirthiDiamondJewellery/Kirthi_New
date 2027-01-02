import { readFileSync } from 'fs'
import { getPayload, type Payload } from 'payload'
import type { ReactNode } from 'react'
import { prerenderToNodeStream } from 'react-dom/static'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { Dashboard } from '@/components/admin/Dashboard'
import { mediaUsage } from '@/lib/mediaUsage'
import { mayBeShown } from '@/lib/mediaRules'
import config from '@/payload.config'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
const { default: AnyPage } = await import('@/app/(frontend)/[...slug]/page')

/** Films and maps that are kept on another website, and what has to be said of a film before it goes on the site. Nobody asks those websites for anything here. */
let payload: Payload, owner: never
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const details = { alt: 'A ring is set', provenance: 'original', source: 'Studio', takenOn: '2026-01-01' } as const, LINK = 'https://www.youtube.com/watch?v=aB3_-xYz901'
let n = 0
const photo = (data = {}) => payload.create({ collection: 'media', data: { ...details, ...data } as never, file: { data: png, mimetype: 'image/png', name: `there-${++n}.png`, size: png.length } })
/** A film of two seconds, with sound unless the silent one is asked for. */
const film = (data = {}, name = 'films/plays.mp4') => { const bytes = readFileSync(new URL(`../${name}`, import.meta.url)); return payload.create({ collection: 'media', data: { ...details, ...data } as never, file: { data: bytes, mimetype: 'video/mp4', name: `there-${++n}.mp4`, size: bytes.length } }) }
const change = (id: number, data: object) => payload.update({ collection: 'media', id, data: data as never, user: owner, overrideAccess: false })
const page = (layout: object[], more = {}) => payload.create({ collection: 'pages', data: { title: `There ${++n}`, _status: 'published', layout, ...more } as never, depth: 0 })
const said = async (p: Promise<unknown>) => p.then(() => 'nothing was refused', (e: Error) => e.message)
const beneath = async (p: Promise<unknown>) => p.then(() => [], (e: { message: string; data?: { errors?: { message: string }[] } }) => e.data?.errors?.map((x) => x.message) ?? [e.message])
const draw = async (node: ReactNode | Promise<ReactNode>) => { let html = ''; for await (const part of (await prerenderToNodeStream(await node)).prelude) html += part; return html.replaceAll('<!-- -->', '').replaceAll('&amp;', '&') }
const seen = async (slug: string) => draw(AnyPage({ params: Promise.resolve({ slug: [slug] }) }))
const WORDS = 'This film has sound. Add its captions, or tick “Nobody speaks in this film”.'

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  for (const c of ['audit-log', 'pages', 'bridal-stories', 'pieces', 'boutiques', 'media', 'users'] as const) await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true } })
  owner = { ...(await payload.create({ collection: 'users', data: { email: 'owner@there.invalid', name: 'The owner', password: 'test-password-1', role: 'owner' } })), collection: 'users' } as never
}, 120_000)
afterAll(async () => { await payload.db.destroy?.() })

describe('a photograph whose film is on YouTube or Vimeo', () => {
  it('keeps one tidy address, however it was typed, and refuses what is none', async () => {
    const m = await photo({ filmLink: ' youtu.be/aB3_-xYz901?si=tracking ', nobodySpeaks: true })
    expect([m.filmLink, m.readyToPublish]).toEqual([LINK, true])
    expect(await beneath(change(m.id, { filmLink: 'https://example.org/film' }))).toEqual([expect.stringMatching(/^This is no film on YouTube or Vimeo\./)])
    expect((await change(m.id, { filmLink: '' })).filmLink).toBeNull()
  })
  it('belongs to a photograph only: an uploaded film has no second address', async () => expect((await film({ filmLink: LINK, nobodySpeaks: true })).filmLink).toBeNull())
  it('can be chosen where only a film can stand, which a photograph without one cannot', async () => {
    const there = await photo({ filmLink: LINK, captionsThere: true }), plain = await photo()
    expect(await beneath(page([{ blockType: 'film', film: plain.id }]))).toEqual(['This is a photograph. Please choose a film here.'])
    const { slug } = await page([{ blockType: 'film', film: there.id }, { blockType: 'gallery', style: 'swipe', items: [{ item: there.id }] }, { blockType: 'imageText', heading: 'Words', media: there.id }], { mainFilm: there.id, mainFilmTitle: 'At the bench' })
    const html = await seen(slug!)
    expect(html.match(/>Play the film</g)).toHaveLength(4); expect(html.match(new RegExp(`href="${LINK.replace('?', '\\?')}"`, 'g'))).toHaveLength(4)
    expect(html).not.toMatch(/<iframe/)
    expect(html).toContain('"embedUrl":"https://www.youtube-nocookie.com/embed/aB3_-xYz901"')
    expect((await mediaUsage(payload, there.id)).map((u) => u.published)).toEqual([true])
  })
  it('on a page needs a word about what is said in it, and one tick takes film and frame off the site together', async () => {
    const m = await photo(), { slug } = await page([{ blockType: 'image', media: m.id }])
    expect(await said(change(m.id, { filmLink: LINK }))).toMatch(/^This is shown on the site .* so it must stay complete\. Nobody has said yet whether this film can be followed/)
    await change(m.id, { filmLink: LINK, captionsThere: true })
    expect(await seen(slug!)).toContain('Play the film')
    await change(m.id, { withheld: true })
    const html = await seen(slug!)
    for (const gone of ['Play the film', 'youtube', m.filename!]) expect(html).not.toContain(gone)
  })
})

it('the owner approves a picture extended with AI together with the film behind it: another film needs another look, another moment in it does not', async () => {
  const from = await photo(), m = await photo({ provenance: 'ai-extended', sourceOriginal: from.id, aiTool: 'A tool', aiNote: 'Wider', approved: true, filmLink: LINK, nobodySpeaks: true })
  expect((await change(m.id, { caption: 'At the bench', filmLink: `${LINK}&t=5s` })).approved).toBe(true)
  expect(await change(m.id, { approved: true, filmLink: LINK.replace('901', '902') })).toMatchObject({ approved: false, readyToPublish: false })
})

describe('the section “Embed”', () => {
  const map = 'https://www.google.com/maps/embed?pb=!1m2!2d76.25!3d10.5'
  it('needs an address that is allowed, a title and a picture, and then shows the picture until somebody taps', async () => {
    const m = await photo()
    expect(await beneath(page([{ blockType: 'embed', url: 'https://example.org/widget', title: 'x', picture: m.id }]))).toEqual([expect.stringMatching(/^Only three things can be shown here/)])
    expect(await beneath(page([{ blockType: 'embed', url: map }]))).toHaveLength(2)
    const made = await page([{ blockType: 'embed', url: `<iframe src="${map}" width="600"></iframe>`, title: 'Where the house is', picture: m.id }]), html = await seen(made.slug!)
    expect((made.layout as { url: string }[])[0].url).toBe(map)
    expect(html).toContain('Show the map'); expect(html).toContain('The map is from Google. Once you open it, Google knows that you were here.')
    expect(html).toContain(': Where the house is'); expect(html).not.toMatch(/<iframe/)
  })
})

describe('the map of a boutique', () => {
  const map = 'https://www.google.com/maps/embed?pb=!1m2!2d76.25!3d10.5', base = { streetAddress: 'A street', locality: 'Kochi', phone: '+91 98000 00003', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }], _status: 'published' }
  const shop = (data: object) => payload.create({ collection: 'boutiques', data: { ...base, name: `Shop ${++n}`, ...data } as never })
  it('is kept as its address alone, only when it is one of Google, and opens on the page, on the card and in the section “Map”', async () => {
    expect(await beneath(shop({ mapEmbed: '<iframe src="https://example.org/maps/embed?pb=1"></iframe>' }))).toEqual([expect.stringMatching(/^This is no map to be shown on a page\./)])
    const b = await shop({ mapEmbed: `<iframe src="${map}" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy"></iframe>` }), without = await shop({})
    expect([b.mapEmbed, without.mapEmbed]).toEqual([map, null])
    expect(await seen(b.slug!)).toContain('Show the map'); expect(await seen(without.slug!)).not.toContain('Show the map')
    for (const layout of [[{ blockType: 'map', boutique: b.id }], [{ blockType: 'boutiqueCard', boutiques: [b.id] }]]) expect((await seen((await page(layout)).slug!)).match(/>Show the map</g)).toHaveLength(1)
  })
})

describe('a film with sound', () => {
  it('is not ready before its captions are there, or the tick that nobody speaks; whether it has sound is read from the film and never from the form', async () => {
    const still = (await photo()).id, loud = await film({ poster: still, silent: true }), quiet = await film({ poster: still }, 'film.mp4')
    expect([loud.silent, loud.readyToPublish, quiet.silent, quiet.readyToPublish]).toEqual([false, false, true, true])
    expect(await said(page([{ blockType: 'film', film: loud.id }]))).toContain(`cannot be shown yet: ${WORDS}`)
    expect((await change(loud.id, { silent: true })).silent).toBe(false)
    expect((await change(loud.id, { captions: '00:00.100 --> 00:00.900\nThe ring is set.' })).readyToPublish).toBe(true)
    await page([{ blockType: 'film', film: loud.id }])
    expect(await said(change(loud.id, { captions: '' }))).toContain(WORDS)
    expect((await change(loud.id, { captions: '', nobodySpeaks: true })).readyToPublish).toBe(true)
  })
  it('that was on the site before anybody asked stays there, can be changed, and stands on the first screen of the admin', async () => {
    const still = (await photo()).id, old = await film({ poster: still })
    await payload.db.updateOne({ collection: 'media', id: old.id, data: { readyToPublish: true } })
    const { slug } = await page([{ blockType: 'film', film: old.id }])
    expect((await change(old.id, { caption: 'At the bench' })).readyToPublish).toBe(true)
    expect(await seen(slug!)).toContain(`/api/media/file/${old.filename}`)
    const first = await draw(Dashboard({ payload, user: owner } as never))
    expect(first).toMatch(new RegExp(`is on the site without captions\\.[\\s\\S]*${old.filename}`))
    // Once its words are there it is like any other, and they stay.
    await change(old.id, { nobodySpeaks: true })
    expect(await said(change(old.id, { nobodySpeaks: false }))).toContain(WORDS)
  })
  it('stays without its still when only that may no longer be shown', async () => {
    const still = await photo(), m = await film({ poster: still.id, nobodySpeaks: true }), { slug } = await page([{ blockType: 'film', film: m.id }])
    expect(await seen(slug!)).toMatch(/<video[^>]* poster=/)
    await change(still.id, { withheld: true })
    expect(mayBeShown(await payload.findByID({ collection: 'media', id: m.id }))).toBe(true)
    const html = await seen(slug!)
    expect(html).toContain(m.filename!); expect(html).not.toMatch(/<video[^>]* poster=/)
  })
})
