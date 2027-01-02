// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Compare, PieceTile } from '@/components/Blocks'
import { Film, isFilm, Media, shapeOf, stillOf } from '@/components/Media'
import { Places } from '@/components/Places'
import { filmProblem, filmThere, mapThere, tidyFilm, tidyMap } from '@/lib/elsewhere'
import { filmsIn } from '@/lib/films'
import { provenanceProblems, standing, soundProblems } from '@/lib/mediaRules'

const ID = 'aB3_-xYz901'
/** The address Google gives under "Share", "Embed a map", with a place of nobody. */
const PB = '!1m18!1m12!1m3!1d3000.5!2d76.25!3d10.5!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x0%3A0x0!2sA%20place!5e0!3m2!1sen!2sin!4v1700000000000!5m2!1sen!2sin'
const MAP = `https://www.google.com/maps/embed?pb=${PB}`

describe('the address of a film on another website', () => {
  it.each([
    `https://youtu.be/${ID}`, `youtu.be/${ID}?si=abcDEF`, `https://www.youtube.com/watch?v=${ID}`, `https://m.youtube.com/watch?app=desktop&v=${ID}&list=PL1`, `youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/shorts/${ID}`, `https://youtube.com/live/${ID}?feature=share`, `https://www.youtube.com/embed/${ID}`, `https://www.youtube-nocookie.com/embed/${ID}`, ` http://YouTube.com/watch?v=${ID} `,
    `https://www.youtube.com/v/${ID}`, `https://music.youtube.com/watch?v=${ID}&si=x`, `<iframe width="560" height="315" src="https://www.youtube.com/embed/${ID}?si=x" title="YouTube video player" allowfullscreen></iframe>`, `\u200ehttps://youtu.be/${ID}\u200b`, `https://youtu.be/${ID}?si=${'x'.repeat(10_000)}`, `https://youtu.be/${ID}?t=99999999999999999999999`,
  ])('becomes that of the player of YouTube which keeps the least: %s', (typed) => {
    expect(filmThere(typed)).toEqual({ of: 'YouTube', page: `https://www.youtube.com/watch?v=${ID}`, player: `https://www.youtube-nocookie.com/embed/${ID}` })
    expect(tidyFilm(typed)).toBe(`https://www.youtube.com/watch?v=${ID}`)
  })
  it.each([['?t=90', 90], ['?t=90s', 90], ['?t=1m30s', 90], ['?t=1h2m3s', 3723], ['?start=12', 12]])('keeps the moment at which it is to begin: %s', (more, seconds) => {
    expect(filmThere(`https://youtu.be/${ID}${more}`)).toMatchObject({ player: `https://www.youtube-nocookie.com/embed/${ID}?start=${seconds}`, page: `https://www.youtube.com/watch?v=${ID}&t=${seconds}s` })
    // What was tidied once is tidied for good.
    expect(tidyFilm(tidyFilm(`https://youtu.be/${ID}${more}`))).toBe(`https://www.youtube.com/watch?v=${ID}&t=${seconds}s`)
  })
  it.each([
    ['https://vimeo.com/123456789', 'https://player.vimeo.com/video/123456789?dnt=1', 'https://vimeo.com/123456789'],
    ['vimeo.com/123456789/a1b2c3d4e5?share=copy', 'https://player.vimeo.com/video/123456789?h=a1b2c3d4e5&dnt=1', 'https://vimeo.com/123456789/a1b2c3d4e5'],
    ['https://vimeo.com/channels/staffpicks/123456789', 'https://player.vimeo.com/video/123456789?dnt=1', 'https://vimeo.com/123456789'],
    ['https://vimeo.com/showcase/1234567/video/123456789', 'https://player.vimeo.com/video/123456789?dnt=1', 'https://vimeo.com/123456789'],
    ['https://vimeo.com/manage/videos/123456789/a1b2c3d4e5', 'https://player.vimeo.com/video/123456789?h=a1b2c3d4e5&dnt=1', 'https://vimeo.com/123456789/a1b2c3d4e5'],
    ['https://player.vimeo.com/video/123456789?h=a1b2c3d4e5&badge=0', 'https://player.vimeo.com/video/123456789?h=a1b2c3d4e5&dnt=1', 'https://vimeo.com/123456789/a1b2c3d4e5'],
  ])('becomes that of the player of Vimeo, which is asked to count nobody: %s', (typed, player, page) => {
    expect(filmThere(typed)).toEqual({ of: 'Vimeo', player, page }); expect(tidyFilm(typed)).toBe(page)
  })
  it.each(['https://www.youtube.com/@somebody', 'https://www.youtube.com/playlist?list=PL1', `https://youtube.com.example.org/watch?v=${ID}`, `https://example.org/?u=https://youtu.be/${ID}`, 'https://youtu.be/short', `https://youtu.be/${ID}x`,
    // Eleven signs long, as the name of a film is, and yet a playlist and a broadcast: the player would stay black.
    'https://www.youtube.com/embed/videoseries?list=PL1', 'https://www.youtube.com/embed/live_stream?channel=UC1', `https://youtu.be/${ID}/more`, `https://youtube.com/redirect?q=https://youtu.be/${ID}`, `https://\u0443outube.com/watch?v=${ID}`, `https://example.org/youtube.com/watch?v=${ID}`, `ftp://youtu.be/${ID}`, 'https://vimeo.com/event/123456', 'https://vimeo.com/ondemand/a/123456789', 'x'.repeat(10_000),
    'https://vimeo.com/somebody', 'https://www.instagram.com/reel/abc/', 'https://example.org/film.mp4', `javascript:alert("youtu.be/${ID}")`, `https://somebody@youtu.be:8080/${ID}`, MAP, 'a film', '/films'])('is refused when it is none: %s', (typed) => {
    expect(filmThere(typed)).toBeNull(); expect(tidyFilm(typed)).toBe(typed)
    expect(filmProblem(typed)).toBe('This is no film on YouTube or Vimeo. Open the film there, press Share, and paste the address here. It looks like https://youtu.be/… or https://vimeo.com/….')
  })
  it('may be missing', () => { expect(filmThere(null)).toBeNull(); expect(tidyFilm('  ')).toBeNull(); expect(filmProblem('')).toBe(true); expect(filmProblem(`youtu.be/${ID}`)).toBe(true) })
})

describe('a map of Google', () => {
  it('is taken out of the HTML that Google gives, or from its address alone', () => {
    const html = `<iframe src="${MAP.replaceAll('&', '&amp;')}" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`
    for (const typed of [MAP, ` ${MAP} `, html]) { expect(tidyMap(typed)).toBe(MAP); expect(mapThere(typed)).toEqual({ of: 'Google', player: MAP, page: 'https://www.google.com/maps/search/?api=1&query=10.5%2C76.25' }) }
  })
  it('may have a name with an apostrophe or in brackets, which Google writes into the HTML in its own way', () => {
    const there = MAP.replace('A%20place', "Mary's%20(Kochi)")
    for (const typed of [there, `<iframe src="${there.replace("'", '&#39;')}" width="600"></iframe>`, `<iframe src="${there.replace("'", '&#x27;').replaceAll('&', '&amp;').replace('&amp;#', '&#')}"></iframe>`]) expect(tidyMap(typed)).toBe(there)
  })
  it('is refused when it is the address of something else, and the sentence says where the right one is', () => {
    for (const typed of ['https://maps.app.goo.gl/abc', 'https://www.google.com/maps/place/Thrissur', `<iframe src="https://example.org/maps/embed?pb=${PB}"></iframe>`, `<iframe src="https://example.org/" src="${MAP}"></iframe>`, `<iframe data-src="${MAP}" src="https://example.org/"></iframe>`, `<script>x</script>${MAP}`, `${MAP}&x=1`, MAP.replace('www.google.com', 'www.google.com@example.org'), MAP.replace('www.google.com', 'www.google.com:8443'), `https://www.google.com/maps/embed?pb=javascript:alert("x")`, `https://www.google.com.example.org/maps/embed?pb=${PB}`, `https://www.google.com/maps/embed?pb=${PB}" onload="x`, `https://youtu.be/${ID}`]) { expect(mapThere(typed)).toBeNull(); expect(tidyMap(typed)).toBe(typed) }
  })
})

const day = { createdAt: '2026-02-01T00:00:00.000Z', updatedAt: '2026-02-01T00:00:00.000Z' }
const frame = (width = 1600, height = 900, more = {}) => ({ id: 8, url: '/api/media/file/frame.webp', mimeType: 'image/webp', alt: 'The ring is set', width, height, filmLink: `https://www.youtube.com/watch?v=${ID}`, ...day, ...more }) as never
const html = (el: React.ReactNode) => renderToStaticMarkup(el).replaceAll('&amp;', '&')

describe('a photograph whose film is on another website', () => {
  it('is a film wherever it is used, and its still is the photograph itself', () => {
    expect(isFilm(frame())).toBe(true); expect(isFilm(frame(4, 5, { filmLink: null }))).toBe(false); expect(isFilm(frame(4, 5, { filmLink: 'https://example.org/' }))).toBe(false)
    expect(stillOf(frame())).toMatchObject({ id: 8, url: '/api/media/file/frame.webp' }); expect(isFilm(stillOf(frame()))).toBe(false)
    expect(shapeOf(frame(1200, 900))).toMatchObject({ width: 16, height: 9 }); expect(shapeOf(frame(1080, 1350))).toMatchObject({ width: 9, height: 16 })
  })
  it('shows the photograph and a button that is a link to the film there, and asks nobody for anything', () => {
    const seen = html(<Media media={frame()} zoom natural loop />)
    expect(seen).toContain('--ratio:16 / 9'); expect(seen).toContain('alt="The ring is set"')
    expect(seen).toMatch(new RegExp(`<a [^>]*href="https://www\\.youtube\\.com/watch\\?v=${ID}"[^>]*>`))
    expect(seen).toContain('Play the film'); expect(seen).toContain('The film is on YouTube. Once you play it, YouTube knows that you were here.')
    expect(seen).not.toMatch(/<iframe|<video|data-zoom|nocookie/)
    expect(html(<Media media={frame(1080, 1920)} />)).toContain('--ratio:9 / 16')
    expect(html(<Film film={frame(1600, 900, { filmLink: 'https://vimeo.com/123456789' })} poster={{ ...(frame() as object), url: '/api/media/file/other.webp' }} name="A morning" />)).toMatch(/aria-label="Play the film: A morning"[\s\S]*other\.webp[\s\S]*The film is on Vimeo\. Once you play it, Vimeo knows that you were here\./)
  })
  it('is only its photograph in a list, where a link leads to the entry', () => {
    const tile = html(<PieceTile piece={{ slug: 'p', name: 'P', images: [{ image: frame() }] }} />)
    expect(tile).toContain('frame.webp'); expect(tile).not.toMatch(/Play the film|youtube/)
  })
  it('is no film where it is only the still of an uploaded one: a list would hold a link within a link', () => {
    const film = { id: 9, url: '/api/media/file/a.mp4', mimeType: 'video/mp4', alt: 'A film', poster: frame(), ...day } as never
    expect(isFilm(stillOf(film))).toBe(false)
    const tile = html(<PieceTile piece={{ slug: 'p', name: 'P', images: [{ image: film }] }} />)
    expect(tile).toContain('frame.webp'); expect(tile).not.toMatch(/Play the film|youtube/)
  })
  it('is only its photograph beneath the handle of a comparison, where nothing can be pressed', () => {
    expect(html(<Compare before={frame()} after={frame(900, 900, { filmLink: null })} names={['Before', 'After']} />)).not.toMatch(/Play the film|youtube/)
  })
  it('is told to search engines with the address of the player', () => {
    expect(filmsIn([{ id: 'a', item: frame(), caption: 'Setting a ring' }], { title: 'A page', createdAt: day.createdAt })).toEqual([{ name: 'Setting a ring', description: 'The ring is set', thumbnail: '/api/media/file/frame.webp', uploaded: day.createdAt, embedUrl: `https://www.youtube-nocookie.com/embed/${ID}` }])
  })
  it('is ready with what a photograph needs, and with a word about what is said in it', () => {
    const photo = { id: 8, alt: 'a', provenance: 'original', source: 's', takenOn: '2026-01-01', mimeType: 'image/webp', filmLink: `https://www.youtube.com/watch?v=${ID}` }
    expect(provenanceProblems(photo)).toEqual([])
    expect(soundProblems(photo)).toEqual(['Nobody has said yet whether this film can be followed without hearing it. Tick “Its captions are on YouTube or Vimeo” or “Nobody speaks in this film”.'])
    expect([standing(photo).readyToPublish, standing({ ...photo, nobodySpeaks: true }).readyToPublish, standing({ ...photo, captionsThere: true }).readyToPublish]).toEqual([false, true, true])
  })
})

describe('the tap on it', () => {
  let page: HTMLElement, root: ReturnType<typeof createRoot>
  beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); page = document.body.appendChild(document.createElement('div')); root = createRoot(page) })
  afterEach(async () => { await act(async () => root.unmount()); page.remove(); vi.unstubAllGlobals() })
  const show = (link?: string) => act(async () => root.render(<Media media={frame(1600, 900, link ? { filmLink: link } : {})} />))
  const tap = async (init: MouseEventInit = {}) => { const e = new MouseEvent('click', { bubbles: true, cancelable: true, ...init }); await act(async () => { page.querySelector('a')!.dispatchEvent(e) }); return e.defaultPrevented }

  it('brings the player into the same place, with the keyboard in it', async () => {
    await show(); const box = page.querySelector<HTMLElement>('.media')!, was = box.getAttribute('style')
    expect(page.querySelector('a')!.getAttribute('role')).toBe('button')
    expect(await tap()).toBe(true)
    const there = page.querySelector('iframe')!
    expect(there.getAttribute('src')).toBe(`https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&playsinline=1`)
    expect([there.title, there.getAttribute('allow'), there.getAttribute('referrerpolicy')]).toEqual(['The ring is set', 'autoplay; encrypted-media; fullscreen; picture-in-picture', 'strict-origin-when-cross-origin'])
    expect(there.parentElement).toBe(box); expect(box.getAttribute('style')).toBe(was); expect(document.activeElement).toBe(there)
    expect(page.textContent).toContain('YouTube knows that you were here')
    expect(page.querySelector('a')).toBeNull()
  })
  it('begins where it was asked to, and asks Vimeo to count nobody', async () => {
    await show('https://vimeo.com/123456789/a1b2c3d4e5'); await tap()
    expect(page.querySelector('iframe')!.getAttribute('src')).toBe('https://player.vimeo.com/video/123456789?h=a1b2c3d4e5&dnt=1&autoplay=1')
  })
  it('with the key for a new tab leads there, as any link does', async () => {
    await show(); page.addEventListener('click', (e) => { if (!e.defaultPrevented) { e.preventDefault(); page.dataset.left = '' } })
    await tap({ ctrlKey: true }); expect(page.querySelector('iframe')).toBeNull(); expect(page.dataset.left).toBe('')
  })
})

describe('the map of a boutique', () => {
  const MAP = 'https://www.google.com/maps/embed?pb=!1m2!2d76.25!3d10.5'
  const shop = (more = {}) => ({ id: 3, name: 'Kochi', slug: 'kochi', streetAddress: 'A street', locality: 'Kochi', phone: '+91 98000 00003', hours: [], mapUrl: 'https://maps.example.test/kochi', ...more }) as never
  let page: HTMLElement, root: ReturnType<typeof createRoot>
  beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); page = document.body.appendChild(document.createElement('div')); root = createRoot(page) })
  afterEach(async () => { await act(async () => root.unmount()); page.remove(); vi.unstubAllGlobals() })

  it('is a button beside the others, a link to the same place without this script, and its card keeps its five lines', () => {
    const plain = html(<Places shops={[shop()]} />), seen = html(<Places shops={[shop({ mapEmbed: MAP })]} />)
    expect(plain).toContain('Open the map'); expect(plain).not.toMatch(/Show the map|Google|<iframe/)
    expect(seen).toMatch(/<a [^>]*href="https:\/\/maps\.example\.test\/kochi"[^>]*aria-label="Show the map: Kochi"[^>]*>Show the map<\/a>/)
    expect(seen).toContain('The map is from Google. Once you open it, Google knows that you were here.')
    // One button is enough for one map.
    expect(seen).not.toMatch(/Open the map|<iframe|google\.com/)
    page.innerHTML = seen; expect(page.querySelector('.place')!.childElementCount).toBe(5)
    expect(html(<Places shops={[shop({ mapEmbed: MAP, mapUrl: null })]} />)).toContain('href="https://www.google.com/maps/search/?api=1&query=10.5%2C76.25"')
  })
  it('opens beneath the button, and an address that is none of Google is no map', async () => {
    await act(async () => root.render(<Places shops={[shop({ mapEmbed: MAP })]} />))
    await act(async () => page.querySelector<HTMLElement>('[role="button"]')!.click())
    const there = page.querySelector('iframe')!
    expect([there.getAttribute('src'), there.title]).toEqual([MAP, 'Map: Kochi']); expect(document.activeElement).toBe(there)
    expect(html(<Places shops={[shop({ mapEmbed: 'https://example.org/map' })]} />)).toBe(html(<Places shops={[shop()]} />))
  })
})
