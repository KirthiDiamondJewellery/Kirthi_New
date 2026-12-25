'use client'

import { Button } from '@payloadcms/ui'
import { useState } from 'react'

/** Asks once more before it acts, then shows the entry as it has become. `trash` is what is to be known about an entry that was deleted. */
export function TakeBackConsent({ address, trash }: { address: string; trash: string | null }) {
  const [step, setStep] = useState<'closed' | 'asked' | 'working'>('closed')
  const [problem, setProblem] = useState('')
  const act = async () => {
    setStep('working')
    try {
      const r = await fetch(address, { method: 'POST', credentials: 'include' })
      if (r.ok) return window.location.reload()
      setProblem(((await r.json()) as { errors?: { message?: string }[] }).errors?.[0]?.message ?? 'This did not work. Try once more, or unpublish the page from the menu with the three dots.')
    } catch {
      setProblem('There is no connection. Try again in a moment.')
    }
    setStep('asked')
  }
  if (step === 'closed') return <div className="kd-consent"><Button buttonStyle="secondary" onClick={() => setStep('asked')}>The client no longer agrees</Button></div>
  return (
    <div className="kd-card kd-consent">
      <h3>{trash ? 'Take its photographs off the site?' : 'Take it off the site?'}</h3>
      <p>{trash ? `The page is gone already. Every photograph and film in it that no other page shows goes now. ${trash}` : 'The page goes at once, together with every photograph and film in it that no other page shows. This entry and the signed paper stay here, for the house.'}</p>
      {problem ? <p role="alert"><strong>{problem}</strong></p> : null}
      <div className="kd-answer">
        <Button onClick={act} disabled={step === 'working'}>{step === 'working' ? 'One moment' : trash ? 'Take them off the site' : 'Take it off the site'}</Button>
        <Button buttonStyle="secondary" onClick={() => setStep('closed')} disabled={step === 'working'}>Leave it as it is</Button>
      </div>
    </div>
  )
}
export default TakeBackConsent
