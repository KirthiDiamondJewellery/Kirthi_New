'use client'

import { useField } from '@payloadcms/ui'
import type { ReactNode } from 'react'
import { dayInWords, indiaDate } from '@/lib/india'
import type { Enquiry } from '@/payload-types'

/** What stands in the form at this moment. Before the form is there, and in a test, it is what was saved. */
const useNow = <T,>(path: string, saved: T) => { const { value } = useField<T>({ path }); return value === undefined ? saved : value }

/** Once a request is not used any more, this stands in the place of the ways to answer it: when it goes, and what the site cannot take back. It follows the tick before anything is saved. */
export function NotUsed({ saved, children }: { saved: Pick<Partial<Enquiry>, 'doNotUse' | 'markedOn' | 'goesOn' | 'mail' | 'mailedTo'>; children: ReactNode }) {
  const marked = useNow('doNotUse', saved.doNotUse), since = useNow('markedOn', saved.markedOn), day = useNow('goesOn', saved.goesOn), mail = useNow('mail', saved.mail)
  if (!marked) return children
  // The night of a day that has begun is over, so the request goes in the next one.
  const when = day && (indiaDate(new Date(day)) > indiaDate(new Date()) ? `in the early hours of ${dayInWords(day)}` : 'in the coming night')
  return (
    <div className="kd-card kd-consent">
      <h3>This request is not used any more</h3>
      <p>{since ? `Since ${dayInWords(since)} nobody` : 'Nobody'} is asked to reply to it, and no mail goes out about it. {when ? `It is deleted for good ${when}.` : 'No day is set, so it stays. If it is to go, enter a day under “Deleted on”.'}</p>
      {mail === 'sent' ? <p>A mail about it went to {saved.mailedTo || 'the boutique'}. The site cannot take that back. Delete it in that mailbox by hand, also under Sent and in the bin.</p> : null}
    </div>
  )
}
export default NotUsed
