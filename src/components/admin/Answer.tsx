import { canBeMailed } from '@/lib/enquiry'
import type { Enquiry } from '@/payload-types'
import { NotUsed, Ways } from './NotUsed'
import { SendMail } from './SendMail'

/** Above a request: the ways to answer it, and the mail to the boutique where it has not gone out but could. */
export function Answer({ data }: { data?: Partial<Enquiry> }) {
  if (!data?.phone && !data?.email) return null
  const { phone, email, rightName, rightPhone, doNotUse, markedOn, goesOn, mail, mailedTo } = data
  return (
    <NotUsed saved={{ doNotUse, markedOn, goesOn, mail, mailedTo }}>
      <Ways saved={{ phone, email, rightName, rightPhone }} />
      {data.id && process.env.SMTP_HOST && canBeMailed(data) ? <SendMail id={data.id} /> : null}
    </NotUsed>
  )
}
export default Answer
