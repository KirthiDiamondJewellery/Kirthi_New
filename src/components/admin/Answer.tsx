import { readable, tel, whatsapp } from '@/lib/contact'
import { canBeMailed } from '@/lib/enquiry'
import type { Enquiry } from '@/payload-types'
import { NotUsed } from './NotUsed'
import { SendMail } from './SendMail'

/** Whoever sends a request writes the address. Signs with a meaning in a link go in code, or one after a "?" could add words and further people to the mail. */
const mailto = (address: string) => `mailto:${encodeURIComponent(address).replace('%40', '@')}`

/** Above a request: the ways to answer it, one tap each on the phone, and the mail to the boutique where it has not gone out but could. */
export function Answer({ data }: { data?: Partial<Enquiry> }) {
  const phone = (data?.rightPhone || data?.phone)?.trim(), chat = whatsapp(phone)
  if (!phone && !data?.email) return null
  const { doNotUse, markedOn, goesOn, mail, mailedTo } = data ?? {}
  return (
    <NotUsed saved={{ doNotUse, markedOn, goesOn, mail, mailedTo }}>
      <div className="kd-answer">
        {phone ? <a className="btn btn--style-primary" href={tel(phone)}>Call {readable(phone)}</a> : null}
        {chat ? <a className="btn btn--style-secondary" href={chat} target="_blank" rel="noreferrer">WhatsApp</a> : null}
        {data?.email ? <a className="btn btn--style-secondary" href={mailto(data.email)}>Write a mail</a> : null}
      </div>
      {data?.id && process.env.SMTP_HOST && canBeMailed(data) ? <SendMail id={data.id} /> : null}
    </NotUsed>
  )
}
export default Answer
