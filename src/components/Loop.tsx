'use client'

import { type HTMLAttributes, useEffect, useRef, useState, type VideoHTMLAttributes } from 'react'

/**
 * A silent film that goes round. It starts by itself unless the device asks for less movement, runs only while it can be
 * seen, and stops when it is told to. Until this script runs, and without it, the film stands still and has the controls
 * of the browser. The place of the button is kept, so nothing moves when it comes.
 */
export function Loop({ frame, name, children, ...film }: VideoHTMLAttributes<HTMLVideoElement> & { frame: HTMLAttributes<HTMLSpanElement>; name?: string }) {
  const video = useRef<HTMLVideoElement>(null), [runs, setRuns] = useState<boolean>()
  // Known in the browser only. Whoever has started it with those controls keeps it running.
  useEffect(() => setRuns(!video.current!.paused || !matchMedia('(prefers-reduced-motion: reduce)').matches), [])
  useEffect(() => {
    const v = video.current!
    if (runs === undefined) return
    if (!runs) return v.pause()
    const inSight = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return v.pause()
      // A phone that saves power refuses. Then the film waits for the button.
      v.play().catch((why: Error) => { if (why.name !== 'AbortError') setRuns(false) })
    }, { threshold: 0.2 })
    inSight.observe(v)
    return () => inSight.disconnect()
  }, [runs])
  return (
    <div className="loop">
      <span {...frame}><video ref={video} aria-label={name} controls={runs === undefined} muted loop playsInline preload="none" {...film}>{children}</video></span>
      <button type="button" style={runs === undefined ? { visibility: 'hidden' } : undefined} onClick={() => setRuns(!runs)}>{runs ? 'Pause the film' : 'Play the film'}{name ? <span className="vh">: {name}</span> : null}</button>
    </div>
  )
}
