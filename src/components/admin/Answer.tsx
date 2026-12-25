import type { Enquiry } from '@/payload-types'

/** Above a request: the ways to answer it, one tap each on the phone. */
export function Answer({ data }: { data?: Partial<Enquiry> }) {
  const phone = data?.phone?.trim(), digits = phone?.replace(/\D/g, '') ?? ''
  if (!phone && !data?.email) return null
  // Written without the country's code it is an Indian number.
  const abroad = phone?.startsWith('+') ? digits : /^0?[6-9]\d{9}$/.test(digits) ? `91${digits.slice(-10)}` : null
  const read = phone?.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2')
  return (
    <div className="kd-answer">
      {phone ? <a className="btn btn--style-primary" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>Call {read}</a> : null}
      {abroad ? <a className="btn btn--style-secondary" href={`https://wa.me/${abroad}`} target="_blank" rel="noreferrer">WhatsApp</a> : null}
      {data?.email ? <a className="btn btn--style-secondary" href={`mailto:${data.email}`}>Write a mail</a> : null}
    </div>
  )
}
export default Answer
