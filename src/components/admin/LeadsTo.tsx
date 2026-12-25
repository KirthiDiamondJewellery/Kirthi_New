'use client'

import { useConfig, useDebounce, useField } from '@payloadcms/ui'
import { useEffect, useState } from 'react'

/** Beneath a box for a link: where it leads just now. A link to a page that is not there is left out of the site, and nobody would know why. */
export function LeadsTo({ path, field }: { path?: string; field?: { admin?: { description?: unknown } } }) {
  const { value } = useField<string>({ path })
  // The window for a link in a running text begins with “https://”. Nobody has typed anything wrong by then.
  const typed = useDebounce(value, 400)?.trim().replace(/^https?:\/\/$/i, '')
  const { config } = useConfig()
  const [note, setNote] = useState<{ link: string; ok: boolean; says: string } | null>(null)
  useEffect(() => {
    if (!typed) return
    const stop = new AbortController()
    fetch(`${config.routes.api}/leads-to?link=${encodeURIComponent(typed)}`, { credentials: 'include', signal: stop.signal })
      .then(async (r) => { if (r.ok) setNote({ link: typed, ...((await r.json()) as { ok: boolean; says: string }) }) }).catch(() => undefined)
    return () => stop.abort()
  }, [typed, config.routes.api])
  const about = field?.admin?.description
  return (
    <div className="field-description">
      {typeof about === 'string' ? <>{about} </> : null}
      <span role="status">{typed && note?.link === typed ? (note.ok ? note.says : <strong>{note.says}</strong>) : null}</span>
    </div>
  )
}
