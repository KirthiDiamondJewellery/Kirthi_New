// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RowName } from '@/components/admin/RowName'
import { SeveralAtOnce } from '@/components/admin/SeveralAtOnce'

type Library = { onBulkSelect: (ticked: Map<number, boolean>) => void; onSelect: (one: { doc: { id: number } }) => void }
const ui = vi.hoisted(() => ({ rows: [] as { id: string; collapsed?: boolean }[], added: [] as unknown[], told: [] as unknown[], opened: [] as string[], library: null as unknown, saved: null as unknown, row: {} as { data?: Record<string, unknown>; rowNumber?: number } }))
vi.mock('@payloadcms/ui', () => ({
  Button: ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <button type="button" onClick={onClick}>{children}</button>,
  useForm: () => ({ addFieldRow: (row: unknown) => { ui.added.push(row) }, dispatchFields: (what: unknown) => { ui.told.push(what) }, getField: () => ({ rows: ui.rows }) }),
  useFormFields: () => ui.rows,
  useListDrawer: () => [(props: Library) => { ui.library = props; return null }, null, { openDrawer: () => ui.opened.push('library'), closeDrawer: () => ui.opened.push('closed') }],
  useBulkUpload: () => ({ drawerSlug: 'upload', setCollectionSlug: (slug: string) => ui.opened.push(slug), setOnSuccess: (f: unknown) => { ui.saved = f } }),
  useModal: () => ({ openModal: (slug: string) => ui.opened.push(slug) }),
  useRowLabel: () => ui.row,
}))

let root: ReturnType<typeof createRoot>
const draw = (what: ReactNode) => act(async () => root.render(what)), words = () => document.body.textContent
const press = (name: string) => act(async () => [...document.querySelectorAll('button')].find((b) => b.textContent === name)!.click())
/** Which picture stands in which line of the list from now on. */
const lines = () => ui.added.map((r) => { const { path, rowIndex, subFieldState } = r as { path: string; rowIndex: number; subFieldState: { item: { value: number } } }; return [path, rowIndex, subFieldState.item.value] })
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); Object.assign(ui, { rows: [], added: [], told: [], opened: [], row: {} })
  root = createRoot(document.body.appendChild(document.createElement('div')))
})
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.unstubAllGlobals() })

it('all that was ticked in the library comes to the end of the list, in the order in which it was ticked', async () => {
  ui.rows = [{ id: 'a' }, { id: 'b' }]
  await draw(<SeveralAtOnce path="gallery" />); await press('Choose several from the library')
  // What was ticked and taken back again stays in the library's own list, as no.
  ;(ui.library as Library).onBulkSelect(new Map([[9, true], [4, false], [7, true]]))
  expect([lines(), ui.opened]).toEqual([[['gallery', 2, 9], ['gallery', 3, 7]], ['library', 'closed']])
})
it('the new lines come folded, and those that were there stay as they are', async () => {
  const gallery = <SeveralAtOnce path="gallery" />
  ui.rows = [{ id: 'open' }]; await draw(gallery); (ui.library as Library).onBulkSelect(new Map([[9, true]])); expect(ui.told).toEqual([])
  ui.rows = [{ id: 'open' }, { id: 'new' }]; await draw(<SeveralAtOnce path="gallery" schemaPath="gallery" />)
  expect(ui.told).toEqual([{ type: 'SET_ALL_ROWS_COLLAPSED', path: 'gallery', updatedRows: [{ id: 'open' }, { id: 'new', collapsed: true }] }])
  // One that somebody adds by hand afterwards is none of its business.
  ui.rows = [...ui.rows, { id: 'by hand' }]; await draw(gallery); expect(ui.told).toHaveLength(1)
})
it('one that is pressed on is taken at once', async () => {
  await draw(<SeveralAtOnce path="layout.1.items" />); (ui.library as Library).onSelect({ doc: { id: 5 } })
  expect(lines()).toEqual([['layout.1.items', 0, 5]])
})
it('what is uploaded from here comes into the list too, and nothing else does', async () => {
  await draw(<SeveralAtOnce path="gallery" />); await press('Upload several')
  ;(ui.saved as (saved: { doc: { id: number } }[]) => void)([{ doc: { id: 31 } }, { doc: { id: 32 } }])
  expect([lines(), ui.opened]).toEqual([[['gallery', 0, 31], ['gallery', 1, 32]], ['media', 'upload']])
})
it('whoever can only read the entry is not offered it', async () => {
  await draw(<SeveralAtOnce path="gallery" readOnly />); expect(words()).toBe('')
})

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
