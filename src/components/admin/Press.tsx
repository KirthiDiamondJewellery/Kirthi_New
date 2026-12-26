'use client'

import { type FormEvent, type ReactNode, useEffect, useState } from 'react'

const BROKEN = 'The connection broke off, so it is not certain whether this was noted. Please load this page again and look before you press it once more.'

/**
 * The form of one step. Without any script it is an ordinary one, and the page says afterwards what came of it. With it a
 * no stands beside the button, what was typed is still there, and a second tap sends nothing twice.
 */
export function Press({ action, button, children, quiet, page }: { action: string; button: string; children?: ReactNode; /** One of several buttons, and not the next thing to do. */ quiet?: boolean; /** The answer is a page of its own. */ page?: boolean }) {
  const [says, setSays] = useState(''), [busy, setBusy] = useState(false)
  // Whoever comes back with the browser's own button would find the screen as it was before the step.
  useEffect(() => {
    const again = (e: PageTransitionEvent) => { if (e.persisted) window.location.reload() }
    window.addEventListener('pageshow', again)
    return () => window.removeEventListener('pageshow', again)
  }, [])
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (busy) return
    const typed = new FormData(e.currentTarget)
    setBusy(true)
    setSays('')
    try {
      const r = await fetch(action, { method: 'POST', headers: { accept: 'application/json' }, body: typed })
      const answer = (await r.json()) as { to?: string; says?: string; errors?: { message?: string }[] }
      if (answer.to) return window.location.assign(answer.to)
      setSays(answer.says ?? answer.errors?.[0]?.message ?? BROKEN)
    } catch { setSays(BROKEN) }
    setBusy(false)
  }
  return (
    <form method="post" action={action} onSubmit={page ? undefined : send}>
      {children}
      <p className="ko-no" role="alert">{says}</p>
      <button className={`btn btn--style-${quiet ? 'secondary' : 'primary'}`} aria-disabled={busy || undefined}>{busy ? 'One moment…' : button}</button>
    </form>
  )
}

/** Puts a text where it can be pasted from. Where the browser does not allow that, the text itself stands beside it and can be marked. */
export function Copy({ text, label }: { text: string; label: string }) {
  const [says, setSays] = useState('')
  const copy = () => navigator.clipboard.writeText(text).then(() => setSays('Copied.'), () => setSays('This browser does not copy. Please mark the text and copy it by hand.'))
  return <span className="ko-copy"><button type="button" className="btn btn--style-secondary" onClick={copy}>{label}</button><span role="status">{says}</span></span>
}
