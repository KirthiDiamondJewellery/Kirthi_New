import { getPayload, handleEndpoints, type Payload } from 'payload'
import type { ReactNode } from 'react'
import { prerenderToNodeStream } from 'react-dom/static'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import HomePage from '@/app/(frontend)/page'
import { Blocks } from '@/components/Blocks'
import { Footer, Menu } from '@/components/Chrome'
import { bySlug } from '@/lib/cms'
import config from '@/payload.config'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }), headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

/** Links are typed by people. However they write one, it leads where they meant, or somebody tells them. */
let payload: Payload
const token: Record<string, string> = {}
const ask = async (method: string, path: string, who: string | null, data?: unknown) => {
  const r = await handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, { method, headers: { 'content-type': 'application/json', ...(who ? { authorization: `JWT ${token[who]}` } : {}) }, body: data === undefined ? undefined : JSON.stringify(data) }) })
  const text = await r.text()
  const json = (() => { try { return JSON.parse(text) } catch { return {} } })()
  return { status: r.status, json, says: ((json.errors ?? []) as { message: string; data?: { errors?: { message: string }[] } }[]).flatMap((e) => [e.message, ...(e.data?.errors ?? []).map((x) => x.message)]).join(' ') }
}
const draw = async (node: ReactNode) => { const { prelude } = await prerenderToNodeStream(node); let html = ''; for await (const part of prelude) html += String(part); return html }
/** Every link that is drawn, as "words > address". */
const links = (html: string) => [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"[^>]*>(.*?)<\/a>/gs)].map(([, href, words]) => `${words.replace(/<[^>]+>/g, '').trim()} > ${href}`)
const page = async (title: string, slug: string, data: Record<string, unknown> = {}) => (await payload.create({ collection: 'pages', draft: data._status === 'draft', data: { title, slug, _status: 'published', ...data } as never })) as unknown as { id: number; slug: string }
const text = (t: string) => ({ type: 'text', text: t, detail: 0, format: 0, mode: 'normal', style: '', version: 1 })
const linked = (words: string, fields: Record<string, unknown>) => ({ type: 'link', version: 3, format: '', indent: 0, direction: null, fields: { linkType: 'custom', newTab: false, ...fields }, children: [text(words)] })
const running = (...children: unknown[]) => ({ blockType: 'richText', body: { root: { type: 'root', format: '', indent: 0, version: 1, direction: null, children: [{ type: 'paragraph', format: '', indent: 0, version: 1, direction: null, textFormat: 0, children }] } } })
const drawn = async (slug: string) => links(await draw(await Blocks({ blocks: (await bySlug('pages', slug))!.layout, here: `/${slug}` })))

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  await payload.updateGlobal({ slug: 'home', data: { layout: [], parts: [] }, context: { internal: true } })
  for (const c of ['audit-log', 'redirects', 'pages', 'boutiques', 'testimonials', 'pieces', 'users'] as const) await payload.delete({ collection: c, where: { id: { exists: true } }, context: { internal: true }, trash: true } as never)
  for (const role of ['owner', 'editor'] as const) {
    const account = { email: `${role}@links.invalid`, password: 'a long enough pass phrase' }
    await payload.create({ collection: 'users', data: { ...account, role } })
    token[role] = (JSON.parse(await (await handleEndpoints({ config, request: new Request('http://localhost/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(account) }) })).text()) as { token: string }).token
  }
}, 120_000)
afterAll(async () => {
  // The next test file finds the menu, the settings and the home page as they come from the box.
  await payload.updateGlobal({ slug: 'navigation', data: { menu: [], footer: [{ label: 'Contact', link: '/contact' }] }, context: { internal: true } })
  await payload.updateGlobal({ slug: 'home', data: { layout: [], parts: [] }, context: { internal: true } })
  await payload.updateGlobal({ slug: 'site-settings', data: { social: [] }, context: { internal: true } })
  await payload.db.destroy?.()
})

describe('the menu, the foot of the page and the necklace', () => {
  it('follow a page to its new address, and wait for it when it is taken down', async () => {
    const heritage = await page('The Heritage', 'heritage')
    const both = [{ label: 'The Heritage', link: '/heritage' }, { label: 'The Boutique', link: '/shop' }]
    expect((await ask('POST', '/globals/navigation', 'editor', { menu: both, footer: both })).status).toBe(200)
    expect((await ask('POST', '/globals/home', 'editor', { parts: both.map((p, i) => ({ ...p, part: ['heritage', 'boutique'][i] })) })).status).toBe(200)
    const everywhere = async () => [await draw(await Menu()), await draw(await Footer()), await draw(await HomePage())].map((html) => links(html).filter((l) => /^The (Heritage|Boutique)/.test(l)))
    const shop = 'The Boutique > /shop', once = ['The Heritage > /heritage', shop], moved = ['The Heritage > /our-heritage', shop]
    // The menu is drawn twice: once more for somebody without JavaScript.
    expect(await everywhere()).toEqual([[...once, ...once], once, once])
    expect((await ask('PATCH', `/pages/${heritage.id}`, 'editor', { slug: 'our-heritage', _status: 'published' })).status).toBe(200)
    expect(await everywhere()).toEqual([[...moved, ...moved], moved, moved])
    await ask('PATCH', `/pages/${heritage.id}`, 'editor', { _status: 'draft' })
    expect(await everywhere()).toEqual([[shop, shop], [shop], [shop]])
    await ask('PATCH', `/pages/${heritage.id}`, 'editor', { _status: 'published' })
    expect((await everywhere())[1]).toEqual(moved)
  })
  it('are kept in one form however they were typed, and never leave a link out without a word', async () => {
    await page('Questions', 'faq')
    const typed = ['/Faq ', 'faq', '/faq/#prices', '/faq?from=footer', 'www.instagram.com/visitor', 'HTTPS://WWW.INSTAGRAM.COM/Visitor', 'info@example.com', '+91 484 123 4567']
    const tidy = ['/faq', '/faq', '/faq#prices', '/faq?from=footer', 'https://www.instagram.com/visitor', 'https://www.instagram.com/Visitor', 'mailto:info@example.com', 'tel:+914841234567']
    const saved = await ask('POST', '/globals/navigation', 'editor', { footer: typed.map((link, i) => ({ label: `L${i}`, link })) })
    expect(saved.json.result.footer.map((l: { link: string }) => l.link)).toEqual(tidy)
    expect(links(await draw(await Footer())).filter((l) => l.startsWith('L'))).toEqual(tidy.map((to, i) => `L${i} > ${to}`))
    for (const link of ['javascript:alert(1)', '//elsewhere.invalid/x', 'data:text/html,x', '/two words']) {
      const refused = await ask('POST', '/globals/navigation', 'editor', { footer: [{ label: 'X', link }] })
      expect([link, refused.status, refused.says]).toEqual([link, 400, expect.stringMatching(/This is no address\. Write \/bespoke for a page of this site/)])
    }
  })
  it('say beside the box where a link leads, or why visitors do not see it', async () => {
    await page('Bespoke, half written', 'bespoke', { _status: 'draft' })
    const note = async (link: string) => { const r = await ask('GET', `/leads-to?link=${encodeURIComponent(link)}`, 'editor'); return [r.json.ok, r.json.says] }
    expect(await note('/faq')).toEqual([true, 'Leads to “Questions”.'])
    expect(await note('Heritage')).toEqual([true, 'Leads to “The Heritage”, which is now at /our-heritage.'])
    expect(await note('/bespoke')).toEqual([false, '“Bespoke, half written” is not published yet. Until it is, this link is left out.'])
    expect(await note('/nowhere')).toEqual([false, 'There is no page at /nowhere. As long as there is none, this link is left out.'])
    expect(await note('instagram.com/visitor')).toEqual([true, 'Leads to another website, instagram.com.'])
    expect(await note('098470 86990')).toEqual([true, 'Starts a call to +91 98470 86990.'])
    expect(await note('98470 86990 98470 86002')).toEqual([false, 'Write one number with its country code, for example +91 98765 43210.'])
    expect(await note('/shop')).toEqual([true, 'Leads to /shop.'])
    expect((await note('javascript:x'))[0]).toBe(false)
    expect((await ask('GET', '/leads-to?link=/bespoke', null)).status).toBe(403)
  })
})

describe('a button in a page', () => {
  const button = (link: string) => [{ blockType: 'hero', heading: 'Come in', actionLabel: 'Look', actionLink: link }, { blockType: 'callToAction', action: 'link', label: 'Read', link }]
  it('leads to the website that was meant, or to the page wherever it is now', async () => {
    await page('Buttons', 'buttons', { layout: button('www.example.com/Ring') })
    expect(await drawn('buttons')).toEqual(['Look > https://www.example.com/Ring', 'Read > https://www.example.com/Ring'])
    await page('Buttons two', 'buttons-two', { layout: button('/heritage') })
    expect(await drawn('buttons-two')).toEqual(['Look > /our-heritage', 'Read > /our-heritage'])
  })
  it('waits for a page that is only a draft, and stands there once it is published', async () => {
    const later = await page('Later', 'later', { _status: 'draft' })
    await page('Buttons three', 'buttons-three', { layout: button('/later') })
    expect(await drawn('buttons-three')).toEqual([])
    await ask('PATCH', `/pages/${later.id}`, 'editor', { _status: 'published' })
    expect(await drawn('buttons-three')).toEqual(['Look > /later', 'Read > /later'])
  })
  it('that leads nowhere by now does not hold up an earlier version of the home page: it is left out there', async () => {
    const gone = await page('Gone since', 'gone-since'), save = (layout: unknown[]) => ask('POST', '/globals/home', 'editor', { layout })
    expect([(await save(button('/gone-since'))).status, (await save([])).status]).toEqual([200, 200])
    await payload.delete({ collection: 'pages', id: gone.id })
    expect((await save(button('/gone-since'))).says).toMatch(/There is no page at \/gone-since/)
    const earlier = (await payload.findGlobalVersions({ slug: 'home', sort: '-createdAt', limit: 5, depth: 0 })).docs.find((v) => v.version.layout?.length)!
    expect((await ask('POST', `/globals/home/versions/${earlier.id}`, 'editor')).status).toBe(200)
    const shown = await draw(await HomePage())
    expect([shown.includes('Come in'), shown.includes('gone-since')]).toEqual([true, false])
    await save([])
  })
  it('cannot be published when it leads nowhere', async () => {
    const p = await page('Buttons four', 'buttons-four', { layout: button('/nowhere'), _status: 'draft' })
    const refused = await ask('PATCH', `/pages/${p.id}`, 'editor', { _status: 'published' })
    expect([refused.status, refused.says]).toEqual([400, expect.stringMatching(/There is no page at \/nowhere, where a link leads: Content, section 1 \(Hero\)[^;]*; Content, section 2 \(Call to action\)/)])
  })
})

describe('a link in a text', () => {
  it('is put right when it is saved, and follows a page that moves', async () => {
    await page('Text', 'text', { layout: [running(linked('one', { url: 'faq' }), linked('two', { url: 'instagram.com/Visitor' }), linked('three', { url: 'info@example.com' }), linked('four', { url: '/heritage#family' }), linked('five', { url: 'https://example.com/a?b=c#d', newTab: true }))] })
    expect(await drawn('text')).toEqual(['one > /faq', 'two > https://instagram.com/Visitor', 'three > mailto:info@example.com', 'four > /our-heritage#family', 'five > https://example.com/a?b=c#d'])
  })
  it('is kept whole however it was typed, also when the screen sends the address of the page along with it', async () => {
    const { id } = await page('Text by hand', 'text-by-hand', { _status: 'draft' })
    // What the window for a link sends: first the beginning it offers, a moment later what was typed.
    const typed = (url: string) => ask('PATCH', `/pages/${id}?autosave=true&draft=true&depth=0`, 'editor', { slug: 'text-by-hand', layout: [{ id: 'a', ...running({ ...linked('us', { url }), id: '6b2ecb35f1a1c19fafe74222' }) }], _status: 'draft' })
    await typed('https://')
    const { doc } = (await typed('www.instagram.com/visitor')).json
    expect(doc.layout[0].body.root.children[0].children[0]).toMatchObject({ id: '6b2ecb35f1a1c19fafe74222', fields: { url: 'https://www.instagram.com/visitor' } })
  })
  it('is plain words while its page is a draft, and is refused when it is no address or leads nowhere', async () => {
    const soon = await page('Soon', 'soon', { _status: 'draft' })
    await page('Text two', 'text-two', { layout: [running(text('Read '), linked('this', { url: '/soon' }))] })
    expect(JSON.stringify((await bySlug('pages', 'text-two'))!.layout)).toContain('"text":"this"')
    expect(await drawn('text-two')).toEqual([])
    await ask('PATCH', `/pages/${soon.id}`, 'editor', { _status: 'published' })
    expect(await drawn('text-two')).toEqual(['this > /soon'])
    for (const [url, says] of [['/nowhere', /There is no page at \/nowhere, where a link leads: Content, section 1 \(Text\)/], ['javascript:alert(1)', /javascript:alert\(1\).*is no address/]] as const) {
      const p = await page('Text three', `text-three-${url.length}`, { layout: [running(linked('x', { url }))], _status: 'draft' })
      const refused = await ask('PATCH', `/pages/${p.id}`, 'editor', { _status: 'published' })
      expect([url, refused.status, refused.says]).toEqual([url, 400, expect.stringMatching(says)])
    }
  })
})

describe('a link that was given an entry, or a file', () => {
  const to = (relationTo: string, value: number) => linked('it', { linkType: 'internal', url: null, doc: { relationTo, value } })
  it('cannot be published once that entry is deleted, or lies in the trash; a draft is on its way', async () => {
    const [draft, live, trash, gone] = [await page('Draft to come', 'draft-to-come', { _status: 'draft' }), await page('Live one', 'live-one'), await page('Trash one', 'trash-one'), await page('Gone one', 'gone-one')]
    const publish = async (id: number) => { const r = await ask('POST', '/pages', 'editor', { title: `Leads to ${id}`, layout: [running(text('See '), to('pages', id))], _status: 'published' }); return [r.status, r.says] }
    // The links are written before the pages go.
    const written = await page('Written before', 'written-before', { layout: [running(to('pages', trash.id))], _status: 'draft' })
    await ask('PATCH', `/pages/${trash.id}`, 'editor', { deletedAt: new Date().toISOString() }); await ask('DELETE', `/pages/${gone.id}`, 'editor')
    for (const id of [draft.id, live.id]) expect(await publish(id)).toEqual([201, ''])
    for (const id of [trash.id, gone.id]) expect(await publish(id)).toEqual([400, expect.stringMatching(/A link leads to an entry that has been deleted: Content, section 1 \(Text\)/)])
    expect((await ask('PATCH', `/pages/${written.id}`, 'editor', { _status: 'published' })).status).toBe(400)
    await ask('PATCH', `/pages/${trash.id}?trash=true`, 'editor', { deletedAt: null, _status: 'draft' })
    expect((await ask('PATCH', `/pages/${written.id}`, 'editor', { _status: 'published' })).says).toBe('')
  })
  it('a file has to be there: one of the site itself, or one of the media library', async () => {
    const picture = await payload.create({ collection: 'media', data: { alt: 'A ring', provenance: 'original', source: 'House', takenOn: '2026-01-01T00:00:00.000Z' } as never, file: { data: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'), mimetype: 'image/png', name: 'a link’s ring.png', size: 70 } })
    const file = `/api/media/file/${encodeURIComponent(picture.filename!)}`
    for (const [i, [link, ok]] of ([[file, true], ['/sitemap.xml', true], ['/size-guide.pdf', false], ['/api/media/file/none.webp', false]] as const).entries()) {
      const r = await ask('POST', '/pages', 'editor', { title: `File ${i}`, slug: `file-${i}`, layout: [running(linked('it', { url: link }))], _status: 'published' })
      expect([link, r.status, r.says]).toEqual([link, ok ? 201 : 400, ok ? '' : expect.stringContaining(`There is no file at ${link}, where a link leads: Content, section 1 (Text)`)])
      const note = (await ask('GET', `/leads-to?link=${encodeURIComponent(link)}`, 'editor')).json
      expect([link, note.ok, note.says]).toEqual([link, ok, ok ? `Leads to ${link}.` : `There is no file at ${link}. Lead to a page of this site instead.`])
    }
    await payload.delete({ collection: 'media', id: picture.id })
  })
})

describe('a box for the address of another website', () => {
  it('makes a map link, a press mention and a social link complete, and takes nothing else', async () => {
    const at = { name: 'Boutique', slug: 'boutique-of-links', streetAddress: 'Road', locality: 'Kochi', phone: '+91 484 123 4567', hours: [{ days: ['Monday'], opens: '10:00', closes: '19:00' }] }
    const made = await ask('POST', '/boutiques', 'owner', { ...at, directionsUrl: 'maps.app.goo.gl/AbCdEf123', mapUrl: ' https://WWW.Google.com/maps/Place ', _status: 'published' })
    expect([made.says, made.json.doc?.directionsUrl, made.json.doc?.mapUrl]).toEqual(['', 'https://maps.app.goo.gl/AbCdEf123', 'https://www.google.com/maps/Place'])
    for (const directionsUrl of ['/shop', 'over the bridge', 'javascript:alert(1)']) expect((await ask('PATCH', `/boutiques/${made.json.doc.id}`, 'owner', { directionsUrl, _status: 'published' })).says, directionsUrl).toMatch(/This leads to another website\. Write its full address, starting with https:\/\//)
    expect((await ask('POST', '/testimonials', 'editor', { kind: 'press', source: 'A paper', text: 'Said.', link: 'example.com/Page' })).json.doc.link).toBe('https://example.com/Page')
    expect((await ask('POST', '/globals/site-settings', 'owner', { social: [{ network: 'Instagram', url: 'instagram.com/kirthi' }] })).json.result.social[0].url).toBe('https://instagram.com/kirthi')
  })
})
