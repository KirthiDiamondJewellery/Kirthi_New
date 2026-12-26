// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ArticleCard, PieceTile } from '@/components/Blocks'
import { Loop } from '@/components/Loop'
import { Figure, Film, Media } from '@/components/Media'

const day = { createdAt: '2026-02-01T00:00:00.000Z', updatedAt: '2026-02-01T00:00:00.000Z' }
const still = (width: number, height: number, url = '/api/media/file/still.webp') => ({ id: 8, url, mimeType: 'image/webp', alt: 'The still', width, height, ...day })
const film = (more = {}) => ({ id: 7, url: '/api/media/file/bench.mp4', mimeType: 'video/mp4', alt: 'The bench', poster: still(1080, 1920), ...day, ...more })
const html = (el: React.ReactNode) => renderToStaticMarkup(el).replaceAll('&amp;', '&')

describe('a film', () => {
  it('stands in its own proportions, which are those of its still picture, and is named', () => {
    const seen = html(<Media media={film()} ratio="16 / 9" zoom natural />)
    expect(seen).toContain('class="media film" style="--ratio:1080 / 1920"')
    expect(seen).toContain('aria-label="The bench"')
    expect(seen).toContain('poster="/_next/image?url=%2Fapi%2Fmedia%2Ffile%2Fstill.webp&w=1200&q=75"')
    expect(seen).toMatch(/<video[^>]* controls=""/)
    expect(seen).not.toContain('data-zoom')
  })
  it('stands in the shape of its place while its still picture may not be shown', () => {
    expect(html(<Media media={film({ poster: null })} ratio="4 / 5" />)).toContain('--ratio:4 / 5')
    expect(html(<Media media={film({ poster: null })} />)).toContain('--ratio:16 / 9')
  })
  it('takes the still picture and the name that a page gives it', () => {
    const seen = html(<Film film={film({ alt: '' })} poster={still(1600, 900, '/api/media/file/other.webp')} name="A morning at the bench" />)
    expect(seen).toContain('other.webp')
    expect(seen).toContain('aria-label="A morning at the bench"')
    expect(seen).toContain('--ratio:1080 / 1920')
  })
  it('carries what is said in it, in the language it is written in', () => {
    const words = 'WEBVTT\n\n00:01.000 --> 00:02.000\n'
    expect(html(<Media media={film({ captions: `${words}The wax is cut.` })} />)).toContain(`<track kind="captions" src="/api/media/captions/7?of=${Date.parse('2026-02-01')}" srcLang="en" label="Captions" default=""/>`)
    expect(html(<Media media={film({ captions: `${words}മെഴുക്` })} loop />)).toContain('srcLang="ml"')
    expect(html(<Media media={film()} />)).not.toContain('<track')
  })
  it('is its still picture in a list, where a link leads to the entry', () => {
    for (const card of [<ArticleCard key="a" article={{ slug: 'a', title: 'A', cover: film() }} />, <PieceTile key="p" piece={{ slug: 'p', name: 'P', images: [{ image: film() }] }} />]) {
      expect(html(card)).toContain('still.webp')
      expect(html(card)).not.toContain('<video')
    }
    expect(html(<ArticleCard article={{ slug: 'a', title: 'A', cover: film({ poster: null }) }} />)).toContain('grid-template-columns:1fr')
    // Without one a piece is known by the next photograph it has.
    expect(html(<PieceTile piece={{ slug: 'p', name: 'P', images: [{ image: film({ poster: 8 }) }, { image: still(4, 5, '/api/media/file/next.webp') }] }} />)).toContain('next.webp')
  })
  it('has its caption beneath it like a photograph', () => expect(html(<Figure media={film()} caption="At the bench" />)).toContain('<figcaption><span>At the bench</span></figcaption>'))
})

describe('the first photograph of a page', () => {
  it('is fetched before the others, and not announced: a browser would fetch the first one of every page that a link leads to', () => {
    const seen = html(<Media media={still(900, 1100)} priority />)
    expect(seen).toContain('fetchPriority="high"')
    expect(seen).not.toContain('rel="preload"')
  })
})

describe('a film that goes round', () => {
  let less: boolean, refuse: string | null, seen: (is: boolean) => void, watched: number, page: HTMLElement, root: ReturnType<typeof createRoot>, playing: boolean
  beforeEach(() => {
    less = false; refuse = null; watched = 0; playing = false
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal('matchMedia', () => ({ matches: less }))
    vi.stubGlobal('IntersectionObserver', class { constructor(tell: (e: { isIntersecting: boolean }[]) => void) { seen = (is) => tell([{ isIntersecting: is }]) } observe() { watched++ } disconnect() { watched-- } })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => { if (refuse) throw new DOMException('no', refuse); playing = true })
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => { playing = false })
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(() => !playing)
    page = document.body.appendChild(document.createElement('div')); root = createRoot(page)
  })
  afterEach(async () => { await act(async () => root.unmount()); page.remove(); vi.unstubAllGlobals(); vi.restoreAllMocks() })
  const show = () => act(async () => root.render(<Loop frame={{ className: 'media film' }} name="The bench" src="/a.mp4" />))
  const button = () => page.querySelector('button')!, press = () => act(async () => button().click())

  it('has the controls of the browser until its own button is there, and starts nothing by itself before', () => {
    const sent = html(<Media media={film()} loop />)
    expect(sent).toMatch(/<video[^>]* controls=""[^>]* loop=""[^>]* preload="none"/)
    expect(sent).toContain('muted=""')
    expect(sent).not.toMatch(/autoplay/i)
    expect(sent).toMatch(/<button type="button" style="visibility:hidden">/)
  })
  it('runs while it can be seen, and stands still when it has been told to', async () => {
    await show()
    expect([playing, page.querySelector('video')!.controls, button().textContent]).toEqual([false, false, 'Pause the film: The bench'])
    await act(async () => seen(true)); expect(playing).toBe(true)
    await act(async () => seen(false)); expect(playing).toBe(false)
    await act(async () => seen(true)); await press()
    expect([playing, watched, button().textContent]).toEqual([false, 0, 'Play the film: The bench'])
    await press(); await act(async () => seen(true))
    expect([playing, watched]).toEqual([true, 1])
  })
  it('waits for the button where the device asks for less movement', async () => {
    less = true; await show()
    expect([playing, watched, button().textContent]).toEqual([false, 0, 'Play the film: The bench'])
    await press(); await act(async () => seen(true)); expect(playing).toBe(true)
  })
  it('waits for the button where the browser refuses, but not because it left the screen while it was starting', async () => {
    refuse = 'AbortError'; await show(); await act(async () => seen(true))
    expect(button().textContent).toMatch(/^Pause/)
    refuse = 'NotAllowedError'; await act(async () => seen(true))
    expect([button().textContent, watched]).toEqual(['Play the film: The bench', 0])
  })
})
