'use client'

import { useAllFormFields } from '@payloadcms/ui'
import type { FormState } from 'payload'
import { useEffect, useRef } from 'react'

/** Payload (3.94.2) waits this long after a change before it asks the site which boxes go with it. */
const WAITS = 250

const valueIn = (state: FormState, box: string) => { const value = state[box]?.value; return typeof value === 'object' ? JSON.stringify(value) : value }

/**
 * Where the answer to an older question comes in during that wait, Payload takes the new change for asked as well. “Original”
 * stands chosen and the box for the photographer does not come up, or a new row stays grey, until something else is changed.
 * On the line of a phone that happens to whoever chooses something within a second of the last letter. So Payload is made to ask
 * once more from here. It asks when anything in the form is different, and this field holds nothing that anybody sees or saves.
 */
export function AskAgain({ path }: { path: string }) {
  const [fields, change] = useAllFormFields()
  const before = useRef(fields), changed = useRef(0)
  useEffect(() => {
    // What the site sends along, such as whether a box is shown, is no change, nor is a value that it sends back as it was.
    if (Object.keys(fields).some((box) => fields[box].value !== before.current[box]?.value && valueIn(fields, box) !== valueIn(before.current, box))) changed.current = performance.now()
    before.current = fields
  }, [fields])
  useEffect(() => {
    const answers = new PerformanceObserver((list) => {
      for (const { name, responseEnd, startTime } of list.getEntries() as PerformanceResourceTiming[]) {
        if (new URL(name).pathname !== location.pathname) continue
        // A moment later, when the form has taken the answer in.
        setTimeout(() => { if (changed.current > Math.max(startTime, responseEnd - WAITS)) change({ type: 'UPDATE', path, errorMessage: String(responseEnd) }) }, WAITS)
      }
    })
    answers.observe({ type: 'resource' })
    return () => answers.disconnect()
  }, [change, path])
  return null
}
export default AskAgain
