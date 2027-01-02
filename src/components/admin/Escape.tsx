'use client'

import { type ReactNode, useEffect } from 'react'

/** What is open within a window. The key is meant for it before it is meant for the window. */
const WITHIN = '.react-datepicker-popper, .rs__menu, .popup__content, .slash-menu-popup'
/** The crosses of the windows that ask first when something in them is not saved. */
const ASKS = '.doc-drawer__header-close, .bulk-upload--drawer-header .drawer-close-button'

/**
 * Escape closes the uppermost window of the admin at once, whatever has been typed into it, and it does so as well when it was
 * only meant for a calendar in that window: the words written for twelve photographs were gone. Here it closes what is open
 * within the window first. After that it does what the cross of the window does, which asks. On a telephone people close things
 * with the way back, and that left the page beneath, with the window and everything in it. There it does the same as Escape.
 * A press on the strip beside a window closed it at once as well. It presses the cross too.
 * Whoever then stays has the cursor where it was. What keeps the keyboard in a window (focus-trap 7) chose everything in the box
 * when it put the cursor back, and the next letter took the place of all the words that somebody had stayed for.
 */
export function Escape({ children }: { children?: ReactNode }) {
  useEffect(() => {
    const hear = (e: KeyboardEvent) => {
      // Whoever is putting a letter together gives up the letter with it, and not the window.
      if (e.key !== 'Escape' || e.isComposing) return
      const top = [...document.querySelectorAll('dialog[open]')].at(-1), within = document.querySelector(WITHIN), cross = top?.querySelector<HTMLElement>(ASKS)
      if (!top || !(within || cross)) return
      // The window goes by the number of the key, and what keeps the keyboard in the window listens at the document. Neither may know this key. What is open within the window hears of it further down.
      Object.defineProperties(e, { key: { configurable: true, value: '' }, keyCode: { value: 0 } })
      if (!within) cross!.click()
    }
    const further = (e: KeyboardEvent) => { delete (e as { key?: string }).key }
    const back = (e: Event & { navigationType?: string }) => {
      if (e.navigationType !== 'traverse' || !e.cancelable || !document.querySelector('dialog[open]')) return
      e.preventDefault()
      // What asks before a page is left asks for the page beneath. Its question would stand over the one of the window.
      e.stopImmediatePropagation()
      ;(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true, cancelable: true }))
    }
    const beside = (e: MouseEvent) => {
      const at = e.target as Element, cross = at.id?.startsWith('close-drawer__') ? at.closest('dialog')?.querySelector<HTMLElement>(ASKS) : null
      if (!cross || at === cross) return
      e.preventDefault()
      e.stopPropagation()
      cross.click()
    }
    const stood = new WeakMap<EventTarget, [number, number]>()
    let from: Element | null = null, when = 0
    const goes = (e: FocusEvent) => { const box = e.target as HTMLInputElement; if (box.matches?.('input') && typeof box.selectionStart === 'number') stood.set(box, [box.selectionStart, box.selectionEnd!]) }
    // Only what was pressed in another window brings the cursor back. Whatever else chooses everything in a box means it: the Tab key, or a program that fills it in.
    const comes = (e: FocusEvent) => { const box = e.target as HTMLInputElement, at = from && Date.now() - when < 1000 && !from.contains(box) && stood.get(box); if (!at) return; from = null; setTimeout(() => { if (box.value && box.selectionStart === 0 && box.selectionEnd === box.value.length) box.setSelectionRange(...at) }) }
    const pressed = (e: Event) => { from = (e.target as Element | null)?.closest?.('dialog') ?? null; when = Date.now() }
    const more = [['focusout', goes], ['focusin', comes], ['keydown', pressed], ['pointerdown', pressed], ['click', pressed]] as [string, EventListener][]
    for (const [name, does] of more) window.addEventListener(name, does, true)
    // Not every browser can say yet that somebody goes back. There it stays as it was.
    const ways = (window as { navigation?: EventTarget }).navigation
    window.addEventListener('keydown', hear, true)
    document.documentElement.addEventListener('keydown', further, true)
    window.addEventListener('click', beside, true)
    ways?.addEventListener('navigate', back, true)
    return () => { for (const [name, does] of more) window.removeEventListener(name, does, true); window.removeEventListener('keydown', hear, true); document.documentElement.removeEventListener('keydown', further, true); window.removeEventListener('click', beside, true); ways?.removeEventListener('navigate', back, true) }
  }, [])
  return children
}
export default Escape
