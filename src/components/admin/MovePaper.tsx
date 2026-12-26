'use client'

import { Button } from '@payloadcms/ui'
import { useState } from 'react'

/** Moves one paper into the locked store, then shows it as it lies there. */
export function MovePaper({ address }: { address: string }) {
  const [working, setWorking] = useState(false), [problem, setProblem] = useState('')
  const act = async () => {
    setWorking(true)
    try {
      const r = await fetch(address, { method: 'POST', credentials: 'include' })
      if (r.ok) return window.location.reload()
      const { message, errors } = (await r.json()) as { message?: string; errors?: { message?: string }[] }
      setProblem(message ?? errors?.[0]?.message ?? 'This did not work. Please try again in a few minutes.')
    } catch {
      setProblem('There is no connection. Try again in a moment.')
    }
    setWorking(false)
  }
  return (
    <div className="kd-card kd-consent">
      <h3>This paper lies in the open file store</h3>
      <p>Whoever has its exact address can open it. In the locked store only staff who are signed in can. What you have typed on this page and not saved yet is lost when it is moved, so save it first.</p>
      {problem ? <p role="alert"><strong>{problem}</strong></p> : null}
      <div className="kd-answer"><Button onClick={act} disabled={working}>{working ? 'One moment' : 'Move it into the locked store'}</Button></div>
    </div>
  )
}
export default MovePaper
