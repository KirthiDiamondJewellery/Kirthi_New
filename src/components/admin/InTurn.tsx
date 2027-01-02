'use client'

import { ServerFunctionsProvider, useServerFunctions } from '@payloadcms/ui'
import type { ServerFunctionClient } from 'payload'
import { type ReactNode, useCallback, useEffect, useRef } from 'react'

/** A form looks at a change a quarter of a second after it was made. A slow machine needs a little longer. */
const LOOKED = 600
const TOUCHES = ['input', 'click', 'pointerup', 'keydown'] as const
export type Boxes = Record<string, { value?: unknown; initialValue?: unknown; rows?: { id: string; collapsed?: boolean }[] }>
/** Nothing is the same however it is written, and a text is the same in whatever order its parts are kept. */
export const plain = (value: unknown) => JSON.stringify(value ?? '', (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v))
/** Whoever is in here hears of every save what was in the boxes when it began. */
export const saves = new Set<(had: Boxes) => void>()

/**
 * After every change a form asks the site which boxes belong on it now. A change made while such an answer is on its way was
 * overlooked when the answer came right after it (Payload 3.94.2): somebody pressed "AI-extended", and the boxes that go with it
 * stayed away until something else was changed. So an answer is handed on only once the form has looked at the last change.
 * The answer also folds every row that nobody has unfolded yet, and a section that was added a moment ago shut itself before a
 * word was written in it. So it says nothing here about rows that the form has already: they stand as they were left.
 *
 * After a save the site sends back what is in every box, and only the box that was changed last was safe from that. Somebody who
 * filled in two boxes while the admin was saving by itself saw the first of them empty again. So the answer to a save brings only
 * what the site itself has made of a box, the address after a new title for example, and not the words it was sent.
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
    // Only the question after a save brings both: what was in the boxes when it began, and what is stored now.
    const { formState: had, data: stored } = (args.args ?? {}) as { formState?: Boxes; data?: unknown }
    if (had && stored) for (const hear of saves) hear(had)
    // What was changed well before the question is part of it, and nobody has to wait.
    const since = performance.now() - 200, answer = await serverFunction(args)
    if (args.name === 'form-state') for (let left; last.current > since && (left = last.current + LOOKED - performance.now()) > 0;) await new Promise((r) => setTimeout(r, Math.ceil(left)))
    const state = (answer as { state?: Boxes } | undefined)?.state
    for (const [path, was] of Object.entries(had ?? {})) {
      const is = state?.[path]
      for (const row of is?.rows ?? []) if (was.rows?.some((r) => r.id === row.id)) delete row.collapsed
      if (is && stored && plain(is.value) === plain(was.value)) { delete is.value; delete is.initialValue }
    }
    return answer
  }, [serverFunction])
  return <ServerFunctionsProvider serverFunction={inTurn}>{children}</ServerFunctionsProvider>
}
export default InTurn
