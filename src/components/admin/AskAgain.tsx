'use client'

import { useAllFormFields } from '@payloadcms/ui'
import { useEffect, useRef } from 'react'

/** Payload (3.94.2) waits this long after a change before it asks the site which boxes go with it. */
const WAITS = 250

/**
 * Where the answer to an older question comes in during that wait, Payload takes the new change for asked as well. “Original”
 * stands chosen and the box for the photographer does not come up, or a new row stays grey, until something else is changed.
 * On the line of a phone that happens to whoever chooses something within a second of the last letter. So Payload is made to ask
 * once more from here. It asks when anything in the form is different, and this field holds nothing that anybody sees or saves.
 */
export function AskAgain({ path }: { path: string }) {
  const [fields, change] = useAllFormFields()
  const own = fields[path], last = useRef(own), waiting = useRef(false)
  useEffect(() => {
    // Every answer brings this field along anew. Nothing else touches it but the line below, which counts how often it has asked.
    const answered = own !== last.current && own?.errorMessage === last.current?.errorMessage
    last.current = own
    if (answered && waiting.current) change({ type: 'UPDATE', path, errorMessage: String(Number(own?.errorMessage ?? 0) + 1) })
    if (!answered) waiting.current = true
    const over = setTimeout(() => { waiting.current = false }, WAITS)
    return () => clearTimeout(over)
  }, [fields, own, change, path])
  return null
}
export default AskAgain
