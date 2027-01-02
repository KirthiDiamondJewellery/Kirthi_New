'use client'

import { DateTimeField, useField, useFormFields } from '@payloadcms/ui'
import type { DateFieldClientComponent } from 'payload'
import type { ReactNode } from 'react'
import { fullNumber, readable, tel, whatsapp } from '@/lib/contact'
import { dayInWords, indiaDate, nightOf } from '@/lib/india'
import type { Enquiry } from '@/payload-types'

/** What stands in the form at this moment. Before the form is there, and in a test, it is what was saved. */
const useNow = <T,>(path: string, saved: T) => { const { value } = useField<T>({ path }); return value === undefined ? saved : value }

/** Whoever sends a request writes the address. Signs with a meaning in a link go in code, or one after a "?" could add words and further people to the mail. */
const mailto = (address: string) => `mailto:${encodeURIComponent(address).replace('%40', '@')}`

/** The ways to answer somebody, one tap each on the phone. */
export function Buttons({ phone, email }: { phone?: string | null; email?: string | null }) {
  const chat = whatsapp(phone)
  return (
    <>
      {phone ? <a className="btn btn--style-primary" href={tel(phone)}>Call {readable(phone)}</a> : null}
      {chat ? <a className="btn btn--style-secondary" href={chat} target="_blank" rel="noreferrer">WhatsApp</a> : null}
      {email ? <a className="btn btn--style-secondary" href={mailto(email)}>Write a mail</a> : null}
    </>
  )
}

/** The same for a request. A right name and a right number count as soon as they stand in their boxes: this part of the page is not made anew when it is saved. */
export function Ways({ saved }: { saved: Pick<Partial<Enquiry>, 'phone' | 'email' | 'rightName' | 'rightPhone'> }) {
  const name = useNow('rightName', saved.rightName)?.trim(), right = fullNumber(useNow('rightPhone', saved.rightPhone))
  return (
    <div className="kd-answer">
      {name ? <p>The right name is {name}.</p> : null}
      <Buttons phone={right ? `+${right}` : saved.phone?.trim()} email={saved.email} />
    </div>
  )
}

/** Once a request is not used any more, this stands in the place of the ways to answer it: when it goes, and what the site cannot take back. It follows the tick before anything is saved. */
export function NotUsed({ saved, children }: { saved: Pick<Partial<Enquiry>, 'doNotUse' | 'markedOn' | 'goesOn' | 'mail' | 'mailedTo'>; children: ReactNode }) {
  const marked = useNow('doNotUse', saved.doNotUse), since = useNow('markedOn', saved.markedOn), day = useNow('goesOn', saved.goesOn), mail = useNow('mail', saved.mail)
  if (!marked) return children
  const night = day && nightOf(day)
  const goes = !day ? 'No day is set, so it stays. If it is to go, enter a day under “Deleted on”.'
    : night === day ? `It is deleted for good in the early hours of ${dayInWords(day)}.`
    : day !== saved.goesOn && indiaDate(new Date(day)) < indiaDate(new Date()) ? 'This day has passed. Choose a later one.'
    : night ? 'It is deleted for good in the coming night.'
    : `It should have been deleted on ${dayInWords(day)}. That did not work. The site tries again every night.`
  return (
    <div className="kd-card kd-consent">
      <h3>This request is not used any more</h3>
      <p>{since ? `Since ${dayInWords(since)} nobody` : 'Nobody'} is asked to reply to it, and no mail goes out about it. {goes}</p>
      {mail === 'sent' ? <p>A mail about it went to {saved.mailedTo || 'the boutique'}. The site cannot take that back. Delete it in that mailbox by hand, also under Sent and in the bin.</p> : null}
    </div>
  )
}

/**
 * The day on which it goes, beneath the tick and there as soon as that is set. A condition would be asked of the server, and
 * Payload forgets to ask when a tick comes just before the answer to an earlier question. Then there is no box for the day.
 * Where several requests are changed at once, the tick stands there only if it was chosen as well.
 */
export const Day: DateFieldClientComponent = (props) => {
  const tick = useFormFields(([boxes]) => boxes.doNotUse)
  return !tick || tick.value ? <DateTimeField {...props} /> : null
}
export default NotUsed
