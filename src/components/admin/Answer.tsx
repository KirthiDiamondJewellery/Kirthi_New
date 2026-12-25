import { readable, tel, whatsapp } from '@/lib/contact'
import type { Enquiry } from '@/payload-types'

/** Above a request: the ways to answer it, one tap each on the phone. */
export function Answer({ data }: { data?: Partial<Enquiry> }) {
  const phone = data?.phone?.trim(), chat = whatsapp(phone)
  if (!phone && !data?.email) return null
  return (
    <div className="kd-answer">
      {phone ? <a className="btn btn--style-primary" href={tel(phone)}>Call {readable(phone)}</a> : null}
      {chat ? <a className="btn btn--style-secondary" href={chat} target="_blank" rel="noreferrer">WhatsApp</a> : null}
      {data?.email ? <a className="btn btn--style-secondary" href={`mailto:${data.email}`}>Write a mail</a> : null}
    </div>
  )
}
export default Answer
