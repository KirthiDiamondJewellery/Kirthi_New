// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OnAPhone } from '@/components/admin/OnAPhone'

let root: ReturnType<typeof createRoot>, ways: EventTarget
beforeEach(async () => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.stubGlobal('navigation', (ways = new EventTarget())); root = createRoot(document.body.appendChild(document.createElement('div'))); await act(async () => root.render(<OnAPhone><main /></OnAPhone>)) })
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('on an iPhone the page stands where it stood when a window closes', async () => {
  vi.stubGlobal('navigator', { platform: 'iPhone' })
  // What holds the page still belongs to the windows of the admin, and only they know where it is.
  const holds = ['@payloadcms/ui', '@faceless-ui/modal', 'body-scroll-lock'].reduce((from, name) => createRequire(from).resolve(name), import.meta.url)
  const { disableBodyScroll: hold, enableBodyScroll: letGo } = await import(/* @vite-ignore */ holds), goes = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const stands = (y: number) => { vi.stubGlobal('scrollY', y); window.dispatchEvent(new Event('scroll')) }, one = document.createElement('dialog')
  stands(640); hold(one); await new Promise(requestAnimationFrame); stands(0); await new Promise(requestAnimationFrame)
  expect(document.body.style.top).toBe('-640px'); letGo(one)
  expect(goes.mock.lastCall?.[1]).toBe(640); expect(document.body.style.position).toBe('')
  // It looks at the window once more after 300 ms. By then this test would be gone, and its window with it.
  await new Promise((r) => setTimeout(r, 400))
})

it('where the way back was held, Safari gets a new entry for the page that stayed, with the next touch', async () => {
  const made = vi.spyOn(window.history, 'pushState'), soon = () => new Promise((r) => setTimeout(r)), touch = (what = 'pointerup', key = '') => document.body.dispatchEvent(Object.assign(new Event(what, { bubbles: true }), { key }))
  const goes = async (held: boolean, navigationType = 'traverse') => { if (held) ways.addEventListener('navigate', (e) => e.preventDefault(), { once: true }); ways.dispatchEvent(Object.assign(new Event('navigate', { cancelable: true }), { navigationType })); await soon() }
  // Not for a way that went on, and not for one that only leads forward. Nothing before the touch: Safari passes over what was made without one.
  await goes(false); touch(); await goes(true, 'push'); touch(); await goes(true); expect(made).not.toHaveBeenCalled()
  touch('keydown', 'Escape'); expect(made).not.toHaveBeenCalled()
  touch(); touch(); expect(made.mock.calls).toEqual([[window.history.state, '']])
  // Whoever goes back again is asked again, and it holds again. Whoever then leaves by another way gets none.
  await goes(true); touch('keydown', 'a'); expect(made).toHaveBeenCalledTimes(2)
  await goes(true); await goes(false); touch(); expect(made).toHaveBeenCalledTimes(2)
  // Every other browser stays where it was when it is held, and a second entry of the same page would only be in the way.
  await act(async () => root.unmount()); vi.stubGlobal('navigator', { vendor: 'Google Inc.' }); root = createRoot(document.body.appendChild(document.createElement('div'))); await act(async () => root.render(<OnAPhone><main /></OnAPhone>))
  await goes(true); touch(); expect(made).toHaveBeenCalledTimes(2)
  // Escape.tsx holds the way back while a window is open and lets nobody else hear of it. What stands within it in the page has heard of it before.
  expect(readFileSync('src/payload.config.ts', 'utf8')).toMatch(/providers: \[.*Escape#Escape.*OnAPhone#OnAPhone/)
})

it('a window that is opened out of a text takes the keyboard away from it', async () => {
  const main = document.querySelector('main')!, soon = () => new Promise((r) => setTimeout(r, 30))
  main.innerHTML = '<textarea></textarea>'; const text = main.querySelector('textarea')!; text.focus()
  const opened = (more = '') => { main.insertAdjacentHTML('beforeend', `<dialog ${more}><input></dialog>`); return [...main.querySelectorAll('dialog')].at(-1)! }
  // One that is not open takes nothing away. One that cannot have the cursor lets it go, one that can gets it.
  opened(); await soon(); expect(document.activeElement).toBe(text)
  opened('open'); await soon(); expect(document.activeElement).toBe(document.body)
  text.focus(); const other = opened('open tabindex="-1"'); await soon(); expect(document.activeElement).toBe(other)
  // What is written in the window itself goes on, and so does the text once the window has gone.
  const box = other.querySelector('input')!; box.focus(); await soon(); expect(document.activeElement).toBe(box)
  for (const d of main.querySelectorAll('dialog')) d.remove(); text.focus(); await new Promise((r) => setTimeout(r, 350)); expect(document.activeElement).toBe(text)
})

it('the list behind “/” stands where it can be seen, also while a keyboard is open', async () => {
  const main = document.querySelector('main')!, frames = async () => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame) }
  /** From where to where the list stands for a line at this height. The editor puts it beneath the line, as if the whole window could be seen. */
  const stands = async (line: number, height: number, offsetTop = 0, editors = line + 32) => {
    vi.stubGlobal('visualViewport', { height, offsetTop })
    main.innerHTML = '<p>/</p><div id="slash-menu"><div></div></div>'
    const list = main.querySelector<HTMLElement>('#slash-menu > div')!
    list.getBoundingClientRect = () => { const top = editors + (parseFloat(list.style.marginTop) || 0), height = Math.min(296, parseFloat(list.style.maxHeight) || 296); return { top, height, bottom: top + height } as DOMRect }
    Range.prototype.getBoundingClientRect = () => ({ top: line, bottom: line + 20 }) as DOMRect
    getSelection()!.collapse(main.querySelector('p')!.firstChild, 1); await frames()
    const { top, bottom } = list.getBoundingClientRect(); return [top, bottom]
  }
  // Low on the screen the list stands above the line and beneath the head of the page, high on it beneath the line and above the keyboard.
  expect(await stands(340, 389)).toEqual([64, 332]); expect(await stands(100, 389)).toEqual([128, 381])
  // An iPhone also pushes what can be seen, and not only the page.
  expect(await stands(500, 389, 254)).toEqual([262, 492])
  // In a window of the admin an iPhone also tells the editor less height, and then the editor puts the list above the line, out of the screen.
  expect(await stands(213, 389, 0, -95)).toEqual([64, 205])
  // Without a keyboard there is room, and the list stays where the editor has put it.
  expect(await stands(340, 768)).toEqual([372, 668])
})
