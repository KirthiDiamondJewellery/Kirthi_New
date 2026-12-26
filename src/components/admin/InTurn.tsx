'use client'

import { ServerFunctionsProvider, useServerFunctions } from '@payloadcms/ui'
import type { ServerFunctionClient } from 'payload'
import { type ReactNode, useCallback, useEffect, useRef } from 'react'

/** A form looks at a change a quarter of a second after it was made. A slow machine needs a little longer. */
const LOOKED = 600
const TOUCHES = ['input', 'click', 'pointerup', 'keydown'] as const
type Boxes = Record<string, { rows?: { id: string; collapsed?: boolean }[] }>

/**
 * After every change a form asks the site which boxes belong on it now. A change made while such an answer is on its way was
 * overlooked when the answer came right after it (Payload 3.94.2): somebody pressed "AI-extended", and the boxes that go with it
 * stayed away until something else was changed. So an answer is handed on only once the form has looked at the last change.
 * The answer also folds every row that nobody has unfolded yet, and a section that was added a moment ago shut itself before a
 * word was written in it. So it says nothing here about rows that the form has already: they stand as they were left.
 * Stands around the whole admin.
 */
export function InTurn({ children }: { children?: ReactNode }) {
  const { serverFunction } = useServerFunctions(), last = useRef(-Infinity)
  useEffect(() => {
    const touched = () => { last.current = performance.now() }
    for (const t of TOUCHES) window.addEventListener(t, touched, true)
    return () => { for (const t of TOUCHES) window.removeEventListener(t, touched, true) }
  }, [])
  const inTurn = useCallback<ServerFunctionClient>(async (args) => {
    // What was changed well before the question is part of it, and nobody has to wait.
    const since = performance.now() - 200, answer = await serverFunction(args)
    if (args.name === 'form-state') for (let left; last.current > since && (left = last.current + LOOKED - performance.now()) > 0;) await new Promise((r) => setTimeout(r, Math.ceil(left)))
    const had = ((args.args ?? {}) as { formState?: Boxes }).formState ?? {}, state = (answer as { state?: Boxes } | undefined)?.state ?? {}
    for (const [path, { rows }] of Object.entries(had)) for (const row of state[path]?.rows ?? []) if (rows?.some((r) => r.id === row.id)) delete row.collapsed
    return answer
  }, [serverFunction])
  return <ServerFunctionsProvider serverFunction={inTurn}>{children}</ServerFunctionsProvider>
}
export default InTurn
