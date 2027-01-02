'use client'

import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { inTurn, nearest, viewAfter } from '@/lib/turn'

export type TurningProps = { frames: string[]; name: string; stage: HTMLElement; done: () => void }

/**
 * Turns a piece with a finger, a mouse or the slider beneath. A finger that moves sideways turns it, one that moves up or
 * down scrolls the page as everywhere. It stops where one lets go, and nothing ever turns by itself. Until a side has come,
 * the nearest one is shown, and before the first the photograph over which all of this lies.
 */
export function Turning({ frames, name, stage, done }: TurningProps) {
  const of = frames.length, [view, setView] = useState(0), [there, setThere] = useState(0)
  const sides = useRef<(HTMLImageElement | undefined)[]>([]), canvas = useRef<HTMLCanvasElement>(null), slider = useRef<HTMLInputElement>(null), hold = useRef<{ finger: number; x: number; from: number } | null>(null)
  useEffect(() => slider.current!.focus({ preventScroll: true }), [])
  useEffect(() => {
    let here = true
    const waiting = inTurn(of)
    const fetchOn = async () => {
      for (let i = waiting.shift(); here && i !== undefined; i = waiting.shift()) {
        const img = new Image()
        img.src = frames[i]
        // One that does not come is left out: the side beside it is shown in its place.
        if (await img.decode().then(() => here, () => false)) { sides.current[i] = img; setThere((n) => n + 1) }
      }
    }
    for (let k = 0; k < 4; k++) void fetchOn()
    return () => { here = false }
  }, [frames, of])
  useEffect(() => {
    const at = nearest(view, Array.from({ length: of }, (_, i) => Boolean(sides.current[i]))), img = at === null ? null : sides.current[at]!, c = canvas.current!
    if (!img) return
    if (c.width !== img.naturalWidth || c.height !== img.naturalHeight) { c.width = img.naturalWidth; c.height = img.naturalHeight }
    c.getContext('2d')!.drawImage(img, 0, 0)
  }, [view, there, of])
  // The first finger turns it. A second one beside it enlarges the page, as everywhere, and turns nothing.
  const take = (e: PointerEvent<HTMLElement>) => { if (e.button || (hold.current && !e.isPrimary)) return; e.currentTarget.setPointerCapture(e.pointerId); hold.current = { finger: e.pointerId, x: e.clientX, from: view } }
  const move = (e: PointerEvent<HTMLElement>) => { if (hold.current?.finger === e.pointerId) setView(viewAfter({ from: hold.current.from, moved: e.clientX - hold.current.x, across: e.currentTarget.clientWidth, of })) }
  const leave = (e: PointerEvent<HTMLElement>) => { if (hold.current?.finger === e.pointerId) hold.current = null }
  // The browser has made something else of it: the page is scrolled or enlarged. Then it was never meant to turn.
  const lose = (e: PointerEvent<HTMLElement>) => { if (hold.current?.finger === e.pointerId) setView(hold.current.from); leave(e) }
  const says = `View ${view + 1} of ${of}`
  return (
    <>
      {createPortal(<canvas ref={canvas} role="img" aria-label={`${name}, ${says.toLowerCase()}`} data-there={there > 0 || undefined} onPointerDown={take} onPointerMove={move} onPointerUp={leave} onPointerCancel={lose} />, stage)}
      <p>
        <input ref={slider} type="range" min={1} max={of} step={1} value={view + 1} aria-label={`Turn the piece: ${name}`} aria-valuetext={says} onChange={(e) => setView(Number(e.target.value) - 1)} />
        <span className="mono">{says}</span>
        <button type="button" onClick={done}>Done</button>
      </p>
    </>
  )
}
