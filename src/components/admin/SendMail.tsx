'use client'

import { useField } from '@payloadcms/ui'
import { useState } from 'react'

/** Sends the mail about a request now, and says what came of it. The page is not loaded again, so notes that are not saved yet stay. */
export function SendMail({ id }: { id: number }) {
  const { setValue } = useField<string>({ path: 'mail' })
  const [step, setStep] = useState<'unsent' | 'working' | 'sent'>('unsent')
  const [says, setSays] = useState('No mail has gone out about this request.')
  const send = async () => {
    setStep('working')
    try {
      const r = await fetch(`/api/enquiries/${id}/mail`, { method: 'POST', credentials: 'include' })
      const { sentTo, errors } = (await r.json()) as { sentTo?: string; errors?: { message?: string }[] }
      if (sentTo) {
        setValue('sent', true)
        setSays(`The mail has gone to ${sentTo}.`)
        return setStep('sent')
      }
      setSays(errors?.[0]?.message ?? 'The mail could not be sent. Try again later, or answer from here.')
    } catch {
      setSays('There is no connection. Try again in a moment.')
    }
    setStep('unsent')
  }
  return (
    <div className="kd-answer">
      <p role="status">{says}</p>
      {step === 'sent' ? null : <button type="button" className="btn btn--style-secondary" onClick={send} disabled={step === 'working'}>{step === 'working' ? 'Sending' : 'Send the mail now'}</button>}
    </div>
  )
}
export default SendMail
