'use client'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

type Words = Record<'soon' | 'late' | 'open', string>
/** The link whose page is on its way, the timers that run until it comes, and what tells the line how long it has been: after a second, after ten. */
let on: HTMLAnchorElement | undefined, timers: ReturnType<typeof setTimeout>[] = [], say = (_: 0 | 1 | 2) => {}

/** The page is there, or nobody waits for it any more. */
export function arrived() {
  timers.forEach(clearTimeout)
  on?.removeAttribute('data-coming')
  on = undefined
  say(0)
}
/** A page is on its way: the link keeps the look it has under the finger, from the next frame on. Nothing here asks what kind of link it is. */
export function coming(link: HTMLAnchorElement) {
  if (link === on) return
  arrived()
  on = link
  timers = [setTimeout(() => link.setAttribute('data-coming', '')), setTimeout(() => say(1), 1000), setTimeout(() => say(2), 10_000)]
}

/** One line above the bar at the foot of the screen for a page that does not come at once. It is a part of every page from the start, so that it is read out when its words come. */
export function Coming({ soon, late, open }: Words) {
  const path = usePathname(), [stage, setStage] = useState(0)
  useEffect(() => {
    say = setStage
    // Next.js has answered this click already if it is going to, and keeps the browser from loading the page itself. A new tab, a call, a download and another website it leaves alone. The buttons of the windows are links as well, for whoever has no script.
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]:not([data-open], [data-close])')
      if (link && e.defaultPrevented && link.origin === location.origin) if (link.pathname === location.pathname) arrived(); else coming(link)
    }
    document.addEventListener('click', onClick); addEventListener('popstate', arrived); addEventListener('pageshow', arrived)
    return () => { document.removeEventListener('click', onClick); removeEventListener('popstate', arrived); removeEventListener('pageshow', arrived) }
  }, [])
  useEffect(arrived, [path])
  return (
    <div className="coming" role="status" ref={(line) => { if (stage) line?.style.setProperty('--up', `${document.querySelector<HTMLElement>('.dock')?.offsetHeight ?? 0}px`) }}>
      {stage ? <p>{stage > 1 ? <>{late} <a href={on?.getAttribute('href') ?? undefined}>{open}</a></> : soon}</p> : null}
    </div>
  )
}
