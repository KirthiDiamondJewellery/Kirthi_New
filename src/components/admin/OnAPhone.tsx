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
