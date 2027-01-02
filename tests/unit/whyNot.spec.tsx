import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { WhyNot } from '@/components/admin/WhyNot'

const form = vi.hoisted(() => ({ fields: {} as Record<string, { value: unknown }> }))
vi.mock('@payloadcms/ui', () => ({ useFormFields: (pick: (c: unknown[]) => unknown) => pick([form.fields]) }))

/** What stands beside "Ready to appear on the site" while the form is filled in, with these boxes besides the four that every original needs. */
const said = (more: Record<string, unknown>) => {
  form.fields = Object.fromEntries(Object.entries({ alt: 'Hands at the bench', provenance: 'original', source: 'The house', takenOn: '2026-03-05', ...more }).map(([k, value]) => [k, { value }]))
  return renderToStaticMarkup(<WhyNot />).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}
const film = new File(['x'], 'bench.mp4', { type: 'video/mp4' }), photograph = new File(['x'], 'bench.jpg', { type: 'image/jpeg' })

it('a film that was just chosen is not called ready while it has no poster frame, and it is said when the box for one comes', () => {
  expect(said({ file: film })).toBe('Not ready, because: Film needs a poster frame. Save the film first. The box for its poster frame comes with that.')
  expect(said({ file: film, mimeType: 'video/webm' })).toBe('Not ready, because: Film needs a poster frame.')
  expect(said({ mimeType: 'video/webm', poster: 7 })).toBe('Nothing is missing. Save it, and it can appear on the site.')
})
it('a photograph needs none', () => {
  expect(said({ file: photograph })).toBe('Nothing is missing. Save it, and it can appear on the site.')
  expect(said({ file: photograph, alt: '' })).toBe('Not ready, because: Alt text is missing.')
})
