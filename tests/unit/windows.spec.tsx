// @vitest-environment jsdom
import fs from 'node:fs'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Escape } from '@/components/admin/Escape'
import { Uploads } from '@/components/admin/Uploads'
import { MEDIA_TYPES, PAPER_TYPES } from '@/lib/fileKinds'

const said = vi.hoisted(() => [] as string[])
vi.mock('@payloadcms/ui', () => ({ toast: { error: (words: string) => said.push(words) }, useUploadHandlers: () => ({ getUploadHandler: () => undefined, setUploadHandler: () => undefined }) }))

let ways: EventTarget, root: ReturnType<typeof createRoot>, heard: Record<string, string | number>, pressed: number, beneath: number
/** The library behind the admin's windows closes the uppermost one by the number of the key. What keeps the keyboard in the window hears of a key before the window does. */
const windowHears = (e: KeyboardEvent) => { heard.window = e.keyCode }, trapHears = (e: KeyboardEvent) => { heard.trap = e.key }
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); ways = new EventTarget(); vi.stubGlobal('navigation', ways); heard = {}; pressed = beneath = said.length = 0
  ways.addEventListener('navigate', () => { beneath++ })
  root = createRoot(document.body.appendChild(document.createElement('div')))
  await act(async () => root.render(<Uploads><Escape><main /></Escape></Uploads>))
  document.addEventListener('keydown', windowHears); document.addEventListener('keydown', trapHears, true)
})
afterEach(async () => { await act(async () => root.unmount()); document.removeEventListener('keydown', windowHears); document.removeEventListener('keydown', trapHears, true); document.body.innerHTML = ''; vi.unstubAllGlobals() })

/** Escape is pressed in a box of the uppermost window, with this standing in the page. */
const escape = (page: string) => {
  document.querySelector('main')!.innerHTML = page
  for (const cross of document.querySelectorAll('.doc-drawer__header-close, .drawer-close-button')) cross.addEventListener('click', () => pressed++)
  const box = document.querySelector('input')!
  box.addEventListener('keydown', (e) => { heard.box = e.key })
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }))
  return [heard, pressed]
}
const cross = '<div class="bulk-upload--drawer-header"><button class="drawer-close-button"></button></div>'

it('Escape does in a window what its cross does, which asks before anything is lost', () => {
  expect(escape(`<dialog open>${cross}<input></dialog>`)).toEqual([{ trap: '', box: 'Escape', window: 0 }, 1])
  expect(escape('<dialog open><button class="doc-drawer__header-close"></button><input></dialog>')).toEqual([{ trap: '', box: 'Escape', window: 0 }, 2])
})
it('it closes a calendar or a list of choices in the window, and the window stays', () => {
  for (const open of ['react-datepicker-popper', 'rs__menu', 'popup__content', 'slash-menu-popup'])
    expect(escape(`<dialog open>${cross}<input></dialog><div class="${open}"></div>`)).toEqual([{ trap: '', box: 'Escape', window: 0 }, 0])
})
it('a window that holds nothing of anybody closes as before, also above one that does', () => {
  expect(escape(`<dialog open>${cross}</dialog><dialog open><input></dialog>`)).toEqual([{ trap: 'Escape', box: 'Escape', window: 27 }, 0])
  expect(escape(`<dialog>${cross}</dialog><input>`)).toEqual([{ trap: 'Escape', box: 'Escape', window: 27 }, 0])
})
it('a press on the strip beside a window does what its cross does, and Escape for a letter that is being put together does nothing here', () => {
  const press = (within: string) => { let gone = 0; document.querySelector('main')!.innerHTML = `<dialog open><button id="close-drawer__one"></button>${within}<input></dialog>`; document.querySelector('.drawer-close-button')?.addEventListener('click', () => pressed++); const strip = document.querySelector<HTMLElement>('#close-drawer__one')!; strip.addEventListener('click', () => gone++); strip.click(); return [pressed, gone] }
  expect(press(cross)).toEqual([1, 0]); expect(press('')).toEqual([1, 1])
  document.querySelector('main')!.innerHTML = `<dialog open>${cross}<input></dialog>`; document.querySelector('.drawer-close-button')!.addEventListener('click', () => pressed++)
  document.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true })); expect(pressed).toBe(1)
})
it('the way back closes the uppermost window, and leaves the page only when none is open', () => {
  const goes = (page: string, navigationType = 'traverse', cancelable = true) => {
    document.querySelector('main')!.innerHTML = page; document.querySelector('.drawer-close-button')?.addEventListener('click', () => pressed++); heard = {}
    return [ways.dispatchEvent(Object.assign(new Event('navigate', { cancelable }), { navigationType })), heard.window, pressed]
  }
  expect(goes(`<dialog open>${cross}</dialog>`)).toEqual([false, 0, 1])
  expect(goes('<dialog open></dialog>')).toEqual([false, 27, 1])
  // What asks before the page beneath is left is not asked while a window is open.
  expect(beneath).toBe(0)
  expect(goes(`<dialog>${cross}</dialog>`)).toEqual([true, undefined, 1]); expect(beneath).toBe(1)
  // Another page is opened from the window, or the browser does not let itself be held.
  expect(goes('<dialog open></dialog>', 'push')).toEqual([true, undefined, 1])
  expect(goes('<dialog open></dialog>', 'traverse', false)).toEqual([true, undefined, 1])
})
it('whoever stays after the question writes on where the cursor stood, and not over every word', async () => {
  document.querySelector('main')!.innerHTML = '<input value="A wedding by the river"><dialog open><button></button></dialog>'
  const box = document.querySelector('input')!, stay = document.querySelector('button')!
  // What keeps the keyboard in a window puts the cursor back and chooses everything.
  const back = async (press = true, then = () => box.select()) => { stay.focus(); if (press) stay.click(); box.focus(); then(); await new Promise((r) => setTimeout(r, 5)); return [box.selectionStart, box.selectionEnd] }
  box.focus(); box.setSelectionRange(9, 9); expect(await back()).toEqual([9, 9])
  // What somebody had chosen stays chosen, and a touch that has put the cursor somewhere else counts.
  box.setSelectionRange(2, 9); expect(await back()).toEqual([2, 9]); expect(await back(true, () => box.setSelectionRange(4, 4))).toEqual([4, 4])
  // Whatever else chooses everything means it: the Tab key, or a program that fills the box in. Also when a window was closed before.
  expect(await back(false)).toEqual([0, 22]); box.setSelectionRange(9, 9); await back(); box.blur(); box.focus(); box.select(); await new Promise((r) => setTimeout(r, 5)); expect([box.selectionStart, box.selectionEnd]).toEqual([0, 22])
})
it('whoever loads the page anew while files wait to be saved is asked', () => {
  const asked = (page: string) => { document.querySelector('main')!.innerHTML = page; return !window.dispatchEvent(new Event('beforeunload', { cancelable: true })) }
  expect([asked('<div class="file-selections__fileRow"></div>'), asked('')]).toEqual([true, false])
})

it('a window ends above the bar of a telephone’s browser, and its cross is not blue on an iPhone', () => {
  const [ours, theirs] = ['src/app/(payload)/custom.scss', 'node_modules/@payloadcms/ui/dist/elements/Drawer/index.scss'].map((f) => fs.readFileSync(f, 'utf8'))
  expect(ours).toMatch(/^\.drawer \{ height: 100dvh; \}$/m)
  // In the admin's own layer and without any weight, so that every colour that the admin gives a button counts for more.
  expect(ours).toMatch(/^@layer payload-default \{ :where\(button\) \{ color: inherit; \} \}$/m)
  // Once the admin does the first by itself, our line can go.
  expect(theirs).toContain('height: 100vh;')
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
