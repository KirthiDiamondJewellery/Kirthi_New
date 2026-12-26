// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RowName } from '@/components/admin/RowName'

const ui = vi.hoisted(() => ({ row: {} as { data?: Record<string, unknown>; rowNumber?: number } }))
vi.mock('@payloadcms/ui', () => ({ useRowLabel: () => ui.row }))

let root: ReturnType<typeof createRoot>
const draw = (what: ReactNode) => act(async () => root.render(what)), words = () => document.body.textContent
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); Object.assign(ui, { row: {} })
  root = createRoot(document.body.appendChild(document.createElement('div')))
})
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.unstubAllGlobals() })

it('a folded row shows the photograph in it, and is called by its caption, or by what the library says of it', async () => {
  const library: Record<string, object> = { '/api/media/7?depth=0': { id: 7, alt: 'Hands at the bench', filename: 'a.webp', thumbnailURL: '/a-small.webp' }, '/api/media/8?depth=0': { id: 8, alt: '', filename: 'b.webm' } }
  vi.stubGlobal('fetch', async (to: string) => Response.json(library[to] ?? null, { status: library[to] ? 200 : 404 }))
  const seen = async (data: Record<string, unknown>) => { ui.row = { data, rowNumber: 2 }; await draw(<RowName label="Image or film" from={['caption']} picture="item" />); return [document.querySelector('img')?.getAttribute('src'), words()] }
  expect(await seen({ item: 7 })).toEqual(['/a-small.webp', 'Hands at the bench'])
  expect(await seen({ item: 7, caption: 'The first evening' })).toEqual(['/a-small.webp', 'The first evening'])
  // A film has no small picture of its own.
  expect(await seen({ item: 8 })).toEqual([undefined, 'b.webm'])
  // The row is still empty, or what stood in it is not in the library any more.
  expect(await seen({})).toEqual([undefined, 'Image or film 3'])
  expect(await seen({ item: 99 })).toEqual([undefined, 'Image or film 3'])
})
