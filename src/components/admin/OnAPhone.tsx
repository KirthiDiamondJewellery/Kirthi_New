'use client'

import { type ReactNode, useEffect } from 'react'

/** The bar with the buttons that stays at the head of a page, and the room between a list and what it must not touch. */
const HEAD = 56, GAP = 8

/** What the admin does not know about telephones. */
export function OnAPhone({ children }: { children?: ReactNode }) {
  // On an iPhone what holds the page still behind a window writes down where it stood without "px" (body-scroll-lock 4.0.0-beta.0). That says nothing to the browser, and when the window closed the page stood at its top, far away from the text or the gallery that a photograph was chosen for.
  useEffect(() => {
    const { style } = document.body, held = () => style.position === 'fixed'
    let at = window.scrollY
    const moves = () => { if (!held()) at = window.scrollY }, hears = new MutationObserver(() => { if (held() && !style.top) style.top = `${-at}px` })
    window.addEventListener('scroll', moves); hears.observe(document.body, { attributes: true, attributeFilter: ['style'] })
    return () => { window.removeEventListener('scroll', moves); hears.disconnect() }
  }, [])

  // Where the way back is held and something asks first, Safari (26.5) goes one page back all the same, for itself alone: its bar goes on loading, and while it does no keyboard comes. The next way back then began one page too early, in another document that nothing can hold, and what was typed was gone. A new entry for the page that stayed puts that right. Safari passes over one that was made without a touch, so it is made with the next touch.
  useEffect(() => {
    if (navigator.vendor !== 'Apple Computer, Inc.') return
    const ways = (window as { navigation?: EventTarget }).navigation, touches = ['pointerup', 'keydown'] as const
    const stop = () => { for (const t of touches) window.removeEventListener(t, stays, true) }
    const stays = (e: Event) => { if ((e as KeyboardEvent).key === 'Escape') return; stop(); window.history.pushState(window.history.state, '') }
    const goes = (e: Event & { navigationType?: string }) => { stop(); if (e.navigationType === 'traverse') setTimeout(() => { if (e.defaultPrevented) for (const t of touches) window.addEventListener(t, stays, true) }) }
    ways?.addEventListener('navigate', goes, true)
    return () => { stop(); ways?.removeEventListener('navigate', goes, true) }
  }, [])

  // A window that was opened out of a text, such as the library behind "/", does not get the cursor on an iPhone. It stayed in the text behind the window, and with it the keyboard, which covered the larger half of the library and pushed its head out of sight.
  useEffect(() => {
    let last: Element | undefined
    const lets = () => { const on = document.activeElement as HTMLElement | null; if (!last?.isConnected || !on || last.contains(on) || !on.matches('[contenteditable="true"], input, textarea')) return; (last as HTMLElement).focus({ preventScroll: true }); if (document.activeElement === on) on.blur() }
    const opens = new MutationObserver(() => {
      const top = [...document.querySelectorAll('dialog[open]')].at(-1)
      if (top !== last && (last = top)) for (const ms of [0, 300]) setTimeout(lets, ms)
    })
    opens.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] })
    return () => opens.disconnect()
  }, [])

  // The keyboard of a telephone lies over the page, and the window keeps its height. The editor puts its list behind "/" where the window has room for it, which was beneath the keyboard, and "/" seemed to do nothing. A list that is not wholly in sight goes to that side of the line where more can be seen, and is no higher than that.
  useEffect(() => {
    let frame = 0
    const place = () => {
      const list = document.querySelector<HTMLElement>('#slash-menu > *'), at = window.getSelection(), seen = window.visualViewport
      frame = list ? requestAnimationFrame(place) : 0
      if (!list || !at?.focusNode || !seen) return
      const from = Math.max(seen.offsetTop, HEAD), to = seen.offsetTop + seen.height, was = list.getBoundingClientRect()
      if (!list.style.maxHeight && was.top >= from && was.bottom <= to) return
      const line = document.createRange()
      line.setStart(at.focusNode, Math.max(0, at.focusOffset - 1)); line.setEnd(at.focusNode, at.focusOffset)
      const { top, bottom } = line.getBoundingClientRect(), above = top - from, beneath = to - bottom
      list.style.maxHeight = `${Math.min(300, Math.max(above, beneath) - 2 * GAP)}px`
      const is = list.getBoundingClientRect(), off = (above > beneath ? top - GAP - is.height : bottom + GAP) - is.top
      if (Math.abs(off) >= 1) list.style.marginTop = `${(parseFloat(list.style.marginTop) || 0) + off}px`
    }
    const comes = new MutationObserver(() => { if (!frame) place() })
    comes.observe(document.body, { childList: true, subtree: true })
    return () => { comes.disconnect(); cancelAnimationFrame(frame) }
  }, [])
  return children
}
export default OnAPhone
