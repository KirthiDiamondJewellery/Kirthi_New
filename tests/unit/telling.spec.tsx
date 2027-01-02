import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Telling } from '@/components/Telling'
import { oneShape } from '@/lib/photoLayout'

const photo = (width: number, height: number, n = 1) => ({ id: n, url: `/api/media/file/stage-${n}.webp`, alt: `Stage ${n}`, width, height, mimeType: 'image/webp' })
const film = { id: 9, url: '/api/media/file/bench.mp4', alt: 'The bench', mimeType: 'video/mp4' }
const told = (...media: unknown[]) => renderToStaticMarkup(<Telling room="column" steps={media.map((media, i) => ({ title: `Step ${i + 1}`, text: 'What is done.', media }))} />)
const held = (html: string) => html.includes('data-held')

describe('a story told while scrolling', () => {
  it('keeps its picture in place when the photographs have one shape', () => {
    expect(held(told(photo(1600, 1600), photo(1600, 1600, 2)))).toBe(true)
    expect(held(told(photo(1600, 2000), photo(1600, 1960, 2), photo(800, 1000, 3)))).toBe(true)
    expect(held(told(photo(1600, 1600), null, photo(1600, 1600, 3), null))).toBe(true)
  })
  it('does not when they could not lie over each other', () => {
    for (const steps of [[photo(1600, 2000), photo(2000, 1600, 2)], [photo(1600, 2000), photo(1600, 1880, 2)], [null, photo(1600, 1600), photo(1600, 1600, 2)], [photo(1600, 1600), null], [photo(1600, 900), film], [film, photo(1600, 900)], [photo(1600, 1600), { ...photo(1600, 1600, 2), width: null }]]) {
      const html = told(...steps)
      expect(held(html)).toBe(false)
      expect(html.match(/<li/g)).toHaveLength(steps.length)
    }
    expect(oneShape([])).toBe(false)
  })
  it('gives every picture the shape of the first, and asks for it as wide as it is drawn', () => {
    const html = told(photo(1600, 2000), photo(1600, 1960, 2))
    expect(html).toContain('style="--n:1;--ratio:0.8"')
    expect(html.match(/style="--ratio:1600 \/ 2000"/g)).toHaveLength(2)
    expect(html).toContain('sizes="(min-width: 900px) min(36vw, 544px, 70vh), clamp(20vw, 80vh - 296px, 95vw)"')
    expect(told(photo(1600, 2000), photo(2000, 1600, 2))).toContain('sizes="(min-width: 900px) min(36vw, 544px), 100vw"')
  })
  it('names every step once, with its number, its title and its words', () => {
    const html = told(photo(1600, 1600), null, photo(1600, 1600, 3))
    expect([...html.matchAll(/<span class="n">(\d)<\/span><div><h3>([^<]+)<\/h3>/g)].map((m) => `${m[1]} ${m[2]}`)).toEqual(['1 Step 1', '2 Step 2', '3 Step 3'])
    expect(html.match(/class="shot"/g)).toHaveLength(2)
  })
  it('leads on from a step, as long as both the words and the address are there', () => {
    const lead = (more: object) => renderToStaticMarkup(<Telling room="column" steps={[{ title: 'The stone', text: 'What is done.', media: photo(1600, 1600), ...more }]} />).match(/<p class="more">.*?<\/p>/)?.[0]
    expect(lead({ moreLabel: 'How to read a report', moreLink: '/journal/reports' })).toBe('<p class="more"><a href="/journal/reports">How to read a report</a></p>')
    for (const half of [{}, { moreLabel: 'How to read a report' }, { moreLink: '/journal/reports' }, { moreLabel: 'How to read a report', moreLink: null }]) expect(lead(half)).toBeUndefined()
  })
  it('marks the steps with more words than there is room for beneath a picture, a link counted with them', () => {
    const long = (...steps: object[]) => [...renderToStaticMarkup(<Telling room="column" steps={steps.map((s, i) => ({ title: 'The stone', media: photo(1600, 1600, i), ...s }))} />).matchAll(/<li( data-long="")?/g)].map((m) => Boolean(m[1]))
    const words = (n: number) => 'seven l '.repeat(n / 8)
    expect(long({}, { text: words(360) }, { text: words(368) }, { text: words(280), moreLabel: 'On', moreLink: '/contact' })).toEqual([false, false, true, true])
  })
  it('leaves the numbers out where the steps have no order', () => {
    const steps = [photo(1600, 1600), photo(1600, 1600, 2)].map((media, i) => ({ title: `Part ${i + 1}`, text: 'What it is.', media }))
    const html = renderToStaticMarkup(<Telling room="column" steps={steps} numbered={false} />)
    expect(held(html)).toBe(true)
    expect(html).toContain('<ul class="steps"')
    expect(html).not.toContain('class="n"')
  })
})
