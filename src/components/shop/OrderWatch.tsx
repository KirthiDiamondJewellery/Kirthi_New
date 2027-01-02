'use client'
import { useEffect } from 'react'

const at = (day: Date, timeZone?: string) => day.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone })

/**
 * The only script of an order, there while it waits (13.6). It looks again whether the money has come, says when five
 * minutes are left, and adds to a time what the clock shows where the reader is. The page does everything without it.
 * `more`: whether the page has the button for more time, and null where nobody is asked to pay just now.
 */
export function OrderWatch({ payBy, mark, more }: { payBy: string | null; mark: string; more: boolean | null }) {
  useEffect(() => {
    const box = document.getElementById('now')!, stood = box.textContent!.replace(/\s/g, ' '), end = Date.parse(payBy ?? ''), left = end - Date.now()
    let every = 0, over = false
    const say = (words: string, link?: string) => {
      const p = document.createElement('p')
      p.append(words, ' ')
      if (link) p.append(Object.assign(document.createElement('a'), { href: location.pathname, textContent: link }))
      box.append(p)
    }
    const look = async () => {
      const now = await fetch(`${location.pathname}/step`, { method: 'POST', body: new URLSearchParams({ do: 'look' }), headers: { accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null), () => null)
      if (over || !now?.mark || now.mark === mark) return
      // Whoever is about to press something is not taken away from it, and does not read twice what stands there already.
      const busy = ![null, document.body, box].includes(document.activeElement as HTMLElement)
      if (busy && stood.includes(now.says)) return
      stop()
      if (busy) return say(now.says, 'Show the order')
      history.replaceState(history.state, '', location.pathname)
      location.reload()
    }
    const stop = () => { over = true; clearInterval(every); warn.forEach(clearTimeout) }
    const watch = () => {
      if (over || document.visibilityState !== 'visible') return
      clearInterval(every)
      let times = 20
      every = window.setInterval(() => { if (times--) void look(); else clearInterval(every) }, 6000)
      void look()
    }
    const warn = left > 0 ? [
      more !== null && left > 300_000 ? window.setTimeout(() => { if (end - Date.now() > 240_000) say(`Five minutes are left.${more ? ' Press “I need more time” if you need it.' : ''}`) }, left - 300_000) : 0,
      window.setTimeout(look, left + 1000),
    ] : []
    const here = [...box.querySelectorAll('time')].flatMap((time) => {
      const when = new Date(time.dateTime), words = document.createTextNode(` (${at(when)} where you are)`)
      if (at(when) === at(when, 'Asia/Kolkata')) return []
      time.after(words)
      return [words]
    })
    addEventListener('pageshow', watch)
    document.addEventListener('visibilitychange', watch)
    // A page that is still loading is shown in a moment, and then it begins by itself.
    if (document.readyState === 'complete') watch()
    return () => { stop(); here.forEach((words) => words.remove()); removeEventListener('pageshow', watch); document.removeEventListener('visibilitychange', watch) }
  }, [payBy, mark, more])
  return null
}
