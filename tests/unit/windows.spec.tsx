// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Uploads } from '@/components/admin/Uploads'
import { MEDIA_TYPES, PAPER_TYPES } from '@/lib/fileKinds'

const said = vi.hoisted(() => [] as string[])
vi.mock('@payloadcms/ui', () => ({ toast: { error: (words: string) => said.push(words) }, useUploadHandlers: () => ({ getUploadHandler: () => undefined, setUploadHandler: () => undefined }) }))

let root: ReturnType<typeof createRoot>
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); said.length = 0
  root = createRoot(document.body.appendChild(document.createElement('div')))
  await act(async () => root.render(<Uploads><main /></Uploads>))
})
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.unstubAllGlobals() })

it('whoever loads the page anew while files wait to be saved is asked', () => {
  const asked = (page: string) => { document.querySelector('main')!.innerHTML = page; return !window.dispatchEvent(new Event('beforeunload', { cancelable: true })) }
  expect([asked('<div class="file-selections__fileRow"></div>'), asked('')]).toEqual([true, false])
})

const file = (name: string, type: string) => new File(['x'], name, { type })
it('of several files that are chosen, dropped or pasted, those that cannot be used are named', () => {
  const choose = (way: string, types: string[], files: File[]) => {
    said.length = 0; document.querySelector('main')!.innerHTML = `<div class="bulk-upload--add-files"><p></p><input type="file" accept="${types.join(', ')}"></div>`
    const input = document.querySelector('input')!
    if (way === 'change') Object.defineProperty(input, 'files', { value: files })
    ;(way === 'change' ? input : document.querySelector('p')!).dispatchEvent(Object.assign(new Event(way, { bubbles: true }), way === 'drop' ? { dataTransfer: { files } } : way === 'paste' ? { clipboardData: { files } } : {}))
    return said.join(' | ')
  }
  const photographs = [file('a.jpg', 'image/jpeg'), file('IMG 1.HEIC', 'image/heic'), file('list.txt', 'text/plain')]
  for (const way of ['change', 'drop', 'paste']) expect(choose(way, MEDIA_TYPES, photographs)).toBe('Left out, because this kind of file is not used here: “IMG 1.HEIC”, “list.txt”. Photographs can be JPEG, PNG, WebP, AVIF or TIFF files, and film MP4, MOV or WebM.')
  expect(choose('change', PAPER_TYPES, [file('a.docx', '')])).toBe('Left out, because this kind of file is not used here: “a.docx”. Papers can be PDF, JPEG or PNG files.')
  expect(choose('change', MEDIA_TYPES, photographs.slice(0, 1))).toBe('')
})
