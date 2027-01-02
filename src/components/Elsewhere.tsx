'use client'

import { type HTMLAttributes, type MouseEvent, type ReactNode, useEffect, useRef, useState } from 'react'

/**
 * A film or a map that is kept on another website. Before the tap there is a picture of the house and a button, and nothing
 * is asked of that website. The tap brings its player into the same place, and the keyboard with it. Without this script the
 * button is what it is made of: a link to the same thing over there. `folded` is without a picture: only the button, and the
 * place for the thing itself opens when it is pressed.
 */
export function Elsewhere({ frame, page, player, press, name, title = name || press, knows, folded, children }: { frame: HTMLAttributes<HTMLSpanElement>; page: string; player: string; press: string; name?: string; title?: string; knows: string; folded?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState(false), there = useRef<HTMLIFrameElement>(null)
  useEffect(() => { if (open) there.current!.focus({ preventScroll: true }) }, [open])
  // With a key held down, or the middle button of a mouse, it leads there in a tab of its own, as every link does.
  const tap = (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); setOpen(true) }
  // Its name begins with the words that stand there, and says once what the picture shows.
  const says = name ? `${press}: ${name}` : undefined
  return (
    <div className={folded ? 'beyond' : 'loop beyond'}>
      {folded && !open ? <a className="btn" href={page} role="button" aria-label={says} onClick={tap}>{press}</a> : <span {...frame}>
        {open
          ? <iframe ref={there} src={player} title={title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
          : <a href={page} role="button" aria-label={says} onClick={tap}>{children}<b className="btn primary">{press}</b></a>}
      </span>}
      <p className="note">{knows}</p>
    </div>
  )
}
