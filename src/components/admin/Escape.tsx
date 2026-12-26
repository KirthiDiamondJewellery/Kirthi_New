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
 */
export function Escape({ children }: { children?: ReactNode }) {
  useEffect(() => {
    const hear = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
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
    // Not every browser can say yet that somebody goes back. There it stays as it was.
    const ways = (window as { navigation?: EventTarget }).navigation
    window.addEventListener('keydown', hear, true)
    document.documentElement.addEventListener('keydown', further, true)
    ways?.addEventListener('navigate', back, true)
    return () => { window.removeEventListener('keydown', hear, true); document.documentElement.removeEventListener('keydown', further, true); ways?.removeEventListener('navigate', back, true) }
  }, [])
  // On an iPhone what holds the page still behind a window writes down where it stood without "px" (body-scroll-lock 4.0.0-beta.0). That says nothing to the browser, and when the window closed the page stood at its top, far away from the text or the gallery that a photograph was chosen for.
  useEffect(() => {
    const { style } = document.body, held = () => style.position === 'fixed'
    let at = window.scrollY
    const moves = () => { if (!held()) at = window.scrollY }, hears = new MutationObserver(() => { if (held() && !style.top) style.top = `${-at}px` })
    window.addEventListener('scroll', moves); hears.observe(document.body, { attributes: true, attributeFilter: ['style'] })
    return () => { window.removeEventListener('scroll', moves); hears.disconnect() }
  }, [])
  return children
}
export default Escape
