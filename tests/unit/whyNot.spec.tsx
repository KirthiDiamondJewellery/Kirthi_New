import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { WhyNot } from '@/components/admin/WhyNot'

const form = vi.hoisted(() => ({ fields: {} as Record<string, { value: unknown; initialValue?: unknown }> }))
vi.mock('@payloadcms/ui', () => ({ useFormFields: (pick: (c: unknown[]) => unknown) => pick([form.fields]) }))

/** What stands beside "Ready to appear on the site" while the form is filled in, with these boxes besides the four that every original needs. */
const said = (more: Record<string, unknown>, before?: Record<string, unknown>) => {
  form.fields = Object.fromEntries(Object.entries({ alt: 'Hands at the bench', provenance: 'original', source: 'The house', takenOn: '2026-03-05', ...more }).map(([k, value]) => [k, { value, ...(before && k in before ? { initialValue: before[k] } : { initialValue: value }) }]))
  return renderToStaticMarkup(<WhyNot />).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}
const film = new File(['x'], 'bench.mp4', { type: 'video/mp4' }), photograph = new File(['x'], 'bench.jpg', { type: 'image/jpeg' })

it('a film that was just chosen is not called ready while it has no poster frame, and it is said when the box for one comes', () => {
  expect(said({ file: film })).toBe('Not ready, because: Film needs a poster frame. Save the film first. The box for its poster frame comes with that.')
  expect(said({ file: film, mimeType: 'video/webm' })).toBe('Not ready, because: Film needs a poster frame.')
  expect(said({ mimeType: 'video/webm', poster: 7, silent: true })).toBe('Nothing is missing. Save it, and it can appear on the site.')
})
it('a photograph needs none', () => {
  expect(said({ file: photograph })).toBe('Nothing is missing. Save it, and it can appear on the site.')
  expect(said({ file: photograph, alt: '' })).toBe('Not ready, because: Alt text is missing.')
})
const WORDS = 'This film has sound. Add its captions, or tick “Nobody speaks in this film”.'
it('a film with sound asks for its captions once the site has looked into it, and the tick beside them answers that', () => {
  expect(said({ mimeType: 'video/webm', poster: 7 })).toBe(`Not ready, because: ${WORDS}`)
  expect(said({ mimeType: 'video/webm', poster: 7, nobodySpeaks: true })).toBe('Nothing is missing. Save it, and it can appear on the site.')
  expect(said({ mimeType: 'video/webm', poster: 7, captions: 'WEBVTT' })).toBe('Nothing is missing. Save it, and it can appear on the site.')
})
it('a film that was ready before anybody asked for its captions stays, and its captions are asked for all the same', () => {
  expect(said({ mimeType: 'video/webm', poster: 7, readyToPublish: true })).toBe(`It stays on the site. One thing is still missing: ${WORDS}`)
  // A photograph that becomes a film was no film before.
  expect(said({ mimeType: 'image/webp', filmLink: 'https://vimeo.com/123456', readyToPublish: true }, { filmLink: null })).toMatch(/^Not ready, because: Nobody has said yet/)
})
