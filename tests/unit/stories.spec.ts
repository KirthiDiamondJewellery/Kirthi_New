import { describe, expect, it } from 'vitest'
import { filmsIn } from '@/lib/films'
import { photoRows } from '@/lib/photoLayout'
import { reservedProblem } from '@/lib/slug'
import { byYear, commissionGist, inOrder, nextAfter, storyGist, storyLine } from '@/lib/stories'
import { article } from '@/lib/structuredData'
import { gist, webAddress } from '@/lib/text'

const wide = { width: 1500, height: 1000 }, tall = { width: 800, height: 1200 }, square = { width: 1000, height: 1000 }
/** The rows as letters: a wide picture between bars, a pair together, one alone by itself. */
const laid = (shapes: ({ width?: number | null; height?: number | null } | null)[]) => photoRows(shapes, (s) => s).map((r) => (r.wide ? 'W' : 'u'.repeat(r.items.length))).join(' ')

describe('photographs are laid out by their shape', () => {
  it('gives a wide one the whole width', () => expect(laid([wide, wide])).toBe('W W'))
  it('puts two upright ones that follow each other side by side', () => expect(laid([tall, tall, wide, tall, tall])).toBe('uu W uu'))
  it('leaves an upright one with no neighbour alone', () => {
    expect(laid([tall])).toBe('u')
    expect(laid([tall, wide, tall])).toBe('u W u')
    expect(laid([tall, tall, tall])).toBe('uu u')
  })
  it('pairs square and nearly square ones with upright ones', () => expect(laid([square, tall, { width: 1150, height: 1000 }, square])).toBe('uu uu'))
  it('treats a picture of unknown size as square, and shows nothing for no pictures', () => {
    expect(laid([{ width: null, height: null }, null])).toBe('uu')
    expect(laid([])).toBe('')
  })
  it('keeps every one of sixty photographs, in the order given', () => {
    const sixty = Array.from({ length: 60 }, (_, i) => ({ n: i, ...(i % 7 === 0 || i % 7 === 3 ? wide : tall) }))
    expect(photoRows(sixty, (s) => s).flatMap((r) => r.items.map((i) => i.item.n))).toEqual(sixty.map((s) => s.n))
  })
  it('keeps the proportion of each, so both pictures of a pair can be made the same height', () => expect(photoRows([tall, square], (s) => s)[0].items.map((i) => i.ratio)).toEqual([800 / 1200, 1]))
})

describe('the order of stories, and the one that follows', () => {
  const entry = (id: number, on: string | null, sortOrder: number | null = null) => ({ id, createdAt: `2026-01-0${id}T00:00:00.000Z`, on, sortOrder })
  const list = [entry(1, null), entry(2, '2024-05-01T00:00:00.000Z'), entry(3, '2026-03-01T00:00:00.000Z'), entry(4, '2020-01-01T00:00:00.000Z', 2), entry(5, '2020-01-01T00:00:00.000Z', 1)]
  const order = inOrder(list, (e) => e.on)
  it('starts with those numbered by hand, then the newest; one without a date goes by the day it was made', () => expect(order.map((e) => e.id)).toEqual([5, 4, 3, 1, 2]))
  it('does not disturb the list it was given', () => expect(list.map((e) => e.id)).toEqual([1, 2, 3, 4, 5]))
  it('leads from each story to the next, and from the last to the first, so every one is reached', () => {
    const seen: number[] = []
    for (let at = 5; seen.length < order.length; at = nextAfter(order, at)!.id) seen.push(at)
    expect(seen).toEqual([5, 4, 3, 1, 2])
    expect(nextAfter(order, 2)?.id).toBe(5)
  })
  it('leads nowhere from the only story, and to the first from a draft that is not in the list', () => {
    expect(nextAfter([list[0]], 1)).toBeNull()
    expect(nextAfter([], 1)).toBeNull()
    expect(nextAfter(order, 99)?.id).toBe(5)
  })
  it('puts dates in order of year, and an entry without a year last', () =>
    expect(byYear([{ year: 'Today' }, { year: '2006' }, { year: 'Since 1975' }, { year: '1990s' }]).map((e) => e.year)).toEqual(['Since 1975', '1990s', '2006', 'Today']))
})

const rich = (...paragraphs: string[]) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children: paragraphs.map((text) => ({ type: 'paragraph', version: 1, children: [{ type: 'text', text, version: 1 }] })) } })

describe('what a story says about itself', () => {
  const story = { title: 'A wedding in Thrissur', brideName: 'A. N.', venue: 'Vadakkunnathan', location: 'Thrissur', weddingDate: '2026-03-31T12:00:00.000Z', tradition: 'Nair ceremony' }
  it('puts the name, the place, the month and the tradition on one line, never the day', () => expect(storyLine(story)).toBe('A. N., Vadakkunnathan, Thrissur, March 2026, Nair ceremony'))
  it('leaves out what is not filled in', () => {
    expect(storyLine({ title: 'x', location: '  ', tradition: 'Nair ceremony' })).toBe('Nair ceremony')
    expect(storyLine({ title: 'x' })).toBe('')
  })
  it('describes a story by its line and its first words', () =>
    expect(storyGist({ ...story, layout: [{ hidden: true, body: rich('Hidden words.') }, { blockType: 'image' }, { body: rich('', 'The necklace was her grandmother’s.', 'It was remade.') }] }, 'The House')).toBe('A. N., Vadakkunnathan, Thrissur, March 2026, Nair ceremony. The necklace was her grandmother’s. It was remade.'))
  it('uses the title when there is little else, and claims nothing', () => {
    expect(storyGist({ title: 'A wedding', location: 'Kochi' }, 'The House')).toBe('A wedding. Kochi')
    expect(storyGist({ title: 'A wedding' }, 'The House')).toBe('A wedding, a bridal story by The House.')
    expect(commissionGist({ title: 'A ring' }, 'The House')).toBe('A ring, a custom commission by The House.')
    expect(commissionGist({ title: 'A ring', brief: rich('One stone, and nothing else.') }, 'The House')).toBe('One stone, and nothing else.')
  })
  it('cuts a long text after a whole word', () => {
    expect(gist('The necklace was drawn, then made again', 24)).toBe('The necklace was drawn…')
    expect(gist('One\n line ', 24)).toBe('One line')
    expect(gist('x'.repeat(50), 24)).toHaveLength(24)
  })
})

describe('the link of a photographer', () => {
  it('is made complete', () => {
    expect(webAddress('https://studio.example/work')).toBe('https://studio.example/work')
    expect(webAddress(' studio.example ')).toBe('https://studio.example')
  })
  it.each(['javascript:alert(1)', '@studio', 'ask the studio', 'mailto:a@b.example', 'https://', '//studio.example', '', null])('is not made from %s', (v) => expect(webAddress(v)).toBeNull())
})

describe('the addresses beneath the two pages', () => {
  it('belong to the stories and the commissions', () => {
    expect(reservedProblem('brides/our-approach')).toMatch(/bridal stories/)
    expect(reservedProblem('bespoke/how-it-works')).toMatch(/custom commissions/)
    expect(reservedProblem('brides')).toBeNull()
    expect(reservedProblem('bespoke')).toBeNull()
  })
})

describe('films for the structured data', () => {
  const poster = { id: 9, mimeType: 'image/webp', url: '/p.webp' }
  const film = (n: number, more = {}) => ({ id: n, mimeType: 'video/mp4', url: `/f${n}.mp4`, alt: `Film ${n}`, createdAt: '2026-01-01T00:00:00.000Z', poster, ...more })
  const page = { title: 'The page', createdAt: '2026-02-02T00:00:00.000Z' }
  it('finds each film once, wherever it is shown, and names it by its caption', () => {
    const found = filmsIn([film(1), [{ id: 'a', item: film(1), caption: 'Again' }, { id: 'b', item: film(2), caption: 'The ceremony' }], [{ id: 'c', blockType: 'processSteps', steps: [{ id: 'd', title: 'Setting', media: film(3) }] }]], page)
    expect(found.map((f) => [f.contentUrl, f.name])).toEqual([['/f1.mp4', 'Film 1'], ['/f2.mp4', 'The ceremony'], ['/f3.mp4', 'Setting']])
    expect(found[1]).toMatchObject({ description: 'Film 2', thumbnail: '/p.webp', uploaded: '2026-01-01T00:00:00.000Z' })
  })
  it('leaves out a film with no poster frame, a hidden block, and what another entry holds', () =>
    expect(filmsIn([film(1, { poster: null }), film(2, { poster: 7 }), { id: 'a', hidden: true, media: film(3) }, { id: 'b', pieces: [{ id: 4, name: 'A ring', film: film(4) }] }, poster, null], page)).toEqual([]))
  it('takes the poster frame of a film block, and a streamed film', () => {
    expect(filmsIn([{ id: 'a', blockType: 'film', film: film(1, { poster: null }), poster }], page)).toHaveLength(1)
    expect(filmsIn([{ id: 'a', blockType: 'film', streamUrl: 'https://film.example/x.mp4', poster }], page)).toEqual([{ name: 'The page', description: 'The page', thumbnail: '/p.webp', uploaded: page.createdAt, contentUrl: 'https://film.example/x.mp4' }])
  })
})

it('an article claims no author and no publishing date', () => {
  const a = article({ url: 'https://x.test', name: 'The House' }, { title: 'A wedding', path: '/brides/a-wedding', image: 'https://x.test/a.webp', modified: '2026-02-02T00:00:00.000Z' })
  expect(a).toEqual({ '@context': 'https://schema.org', '@type': 'Article', headline: 'A wedding', url: 'https://x.test/brides/a-wedding', mainEntityOfPage: 'https://x.test/brides/a-wedding', image: 'https://x.test/a.webp', dateModified: '2026-02-02T00:00:00.000Z', publisher: { '@id': 'https://x.test/#organization' } })
})
