import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { hasText, Rich } from '@/components/Rich'

const text = (t: string) => ({ type: 'text', text: t, version: 1, format: 0, mode: 'normal', style: '', detail: 0 })
const node = (type: string, children: unknown[], more = {}) => ({ type, children, version: 1, format: '', indent: 0, direction: 'ltr', ...more })
const doc = (...children: unknown[]) => ({ root: node('root', children) })
const link = (fields: Record<string, unknown>, words: string) => node('paragraph', [text('See '), node('link', [text(words)], { fields: { newTab: false, ...fields } }), text('.')])
const draw = (...children: unknown[]) => renderToStaticMarkup(<Rich data={doc(...children)} />)
const picture = { id: 7, filename: 'ring.webp', mimeType: 'image/webp', url: '/api/media/file/ring.webp', width: 1600, height: 2000, alt: 'A ring', caption: 'On the bench' }

describe('running text', () => {
  it('shows a picture at the size the screen needs, with its words, and nothing where one was taken out', () => {
    const html = draw(node('upload', [], { relationTo: 'media', value: picture }))
    expect(html).toContain('/_next/image?url=%2Fapi%2Fmedia%2Ffile%2Fring.webp')
    expect(html).toMatch(/alt="A ring".*On the bench/)
    // On a wide screen as wide as its column, and no taller than the window (styles.css).
    expect(html).toContain('sizes="(min-width: 900px) min(64vw, 972px, 69vh), 100vw"')
    // A section that gives it more room than the column says so.
    expect(renderToStaticMarkup(<Rich data={doc(node('upload', [], { relationTo: 'media', value: picture }))} sizes={() => '88vw'} />)).toContain('sizes="88vw"')
    expect(draw(node('upload', [], { relationTo: 'media', value: null }), node('paragraph', [text('After it.')]))).toBe('<div class="richtext"><p>After it.</p></div>')
    expect(draw(node('upload', [], { relationTo: 'documents', value: { id: 1, filename: 'consent.pdf', url: '/api/documents/file/consent.pdf', mimeType: 'application/pdf' } }), node('paragraph', [text('x')]))).not.toContain('consent')
  })
  it('leads to the page of an entry, and is plain text when that page is not there', () => {
    const to = (relationTo: string, value: unknown) => draw(link({ linkType: 'internal', doc: { relationTo, value } }, 'this ring'))
    expect(to('pieces', { id: 1, slug: 'a-ring' })).toContain('<a href="/shop/a-ring">this ring</a>')
    expect(to('journal', { id: 1, slug: 'on-colour' })).toContain('href="/journal/on-colour"')
    for (const gone of [null, 12, { id: 1 }]) expect(to('pieces', gone)).toBe('<div class="richtext"><p>See this ring.</p></div>')
    expect(to('users', { id: 1, slug: 'x' })).not.toContain('<a')
  })
  it('keeps good addresses and drops the others', () => {
    const at = (url: string, more = {}) => draw(link({ linkType: 'custom', url, ...more }, 'here'))
    expect(at('https://www.gia.edu/report-check')).toContain('<a href="https://www.gia.edu/report-check">here</a>')
    expect(at('https://www.gia.edu/', { newTab: true })).toContain('rel="noopener noreferrer"')
    expect(at('/journal')).toContain('href="/journal"')
    expect(at('mailto:info@house.invalid')).toContain('href="mailto:')
    for (const bad of ['javascript:alert(1)', '//elsewhere.invalid/x', 'data:text/html,x', '', ' ']) expect(at(bad), bad).not.toContain('<a')
  })
  it('has no second main heading, and leaves no trace of an empty text', () => {
    expect(draw(node('heading', [text('Title')], { tag: 'h1' }))).toBe('<div class="richtext"><h2>Title</h2></div>')
    expect(draw(node('paragraph', []))).toBe('')
    expect([hasText(null), hasText(doc()), hasText(doc(node('paragraph', [text('  ')]))), hasText(doc(node('upload', [], { value: null }))), hasText(doc(node('upload', [], { value: picture })))]).toEqual([false, false, false, false, true])
  })
})
