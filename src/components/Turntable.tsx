'use client'

import { type ComponentType, type ReactNode, useEffect, useRef, useState } from 'react'
import type { TurningProps } from './Turning'

/**
 * A piece seen from all sides: one more stop in its gallery. Before the tap it is its first photograph with a button
 * beneath. What turns it, and the other photographs, come only when somebody presses that. Without this script it is a
 * photograph like the others. The place of the button is kept, so nothing moves when it comes or goes.
 */
export function Turntable({ frames, name, children }: { frames: string[]; name: string; children: ReactNode }) {
  const [stage, setStage] = useState<HTMLDivElement | null>(null), [Turning, setTurning] = useState<ComponentType<TurningProps>>(), button = useRef<HTMLButtonElement>(null), back = useRef(false)
  useEffect(() => { if (!Turning && back.current) button.current!.focus({ preventScroll: true }) }, [Turning])
  // When the line is lost in this moment, the button simply stays, to be pressed again.
  const begin = () => void import('./Turning').then((m) => { back.current = true; setTurning(() => m.Turning) }, () => {})
  return (
    <div className="sides">
      <div ref={setStage} className="sides-stage">{children}</div>
      {Turning && stage ? <Turning frames={frames} name={name} stage={stage} done={() => setTurning(undefined)} /> : <p>{stage ? <button ref={button} type="button" className="btn primary" onClick={begin}>Turn the piece</button> : null}</p>}
    </div>
  )
}
