import { fullNumber, moreThanOne } from './contact'
import { CHECK_PHONE } from './enquiry'
import { indiaDate, noonOf } from './india'
import type { Complaint, ComplaintChanged, NewComplaint } from './orders/contract'
import { newReference } from './orders/rules'
import { oneLine } from './text'

/** The same day of the next month in India, or its last day where that month is shorter. */
export function monthLater(from: Date) {
  const [y, m, d] = indiaDate(from).split('-').map(Number), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return noonOf(new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10))
}

/** Every complaint gets a number and its dates, whoever types it in. */
export const newComplaint: NewComplaint = ({ data, operation, originalDoc }) => {
  const now = new Date(), settledAt = data.state === 'settled' ? (originalDoc?.settledAt ?? now.toISOString()) : null
  if (operation === 'update') return { ...data, settledAt }
  const told = new Date(data.receivedAt || now), received = told > now ? now : told
  // The box itself says that this is no date.
  if (Number.isNaN(told.getTime())) return data
  return { ...data, number: newReference(), receivedAt: received.toISOString(), settleBy: monthLater(received), settledAt }
}

/**
 * The mails that a complaint causes, as lines of the trail, written together with the complaint itself. The queue sends
 * them. A copy that has gone another way already, by post for instance, does not go out a second time.
 */
export const complaintChanged: ComplaintChanged = async ({ doc, previousDoc, operation, req }) => {
  const now = new Date().toISOString(), fresh = operation === 'create'
  const due = (what: string, to: 'buyer' | 'house') => req.payload.create({ collection: 'order-events', data: { complaint: doc.id, kind: 'mail', what, to, at: now, dueAt: now }, req })
  if (fresh && doc.email && !doc.copySentAt) await due('complaint', 'buyer')
  if (fresh) await due('house-complaint', 'house')
  if (doc.email && doc.state === 'settled' && previousDoc?.state !== 'settled') await due('complaint-answer', 'buyer')
  return doc
}

/** What somebody has typed into the form for complaints. An answer has to arrive, so whatever is given to reach him has to be whole. */
export function checkComplaint(typed: Record<string, string>): { errors: Record<string, string> } | { data: Pick<Complaint, 'name' | 'phone' | 'email' | 'orderNumber' | 'text'> } {
  const errors: Record<string, string> = {}, box = (name: string) => oneLine(typed[name]?.replace(/\p{Cf}/gu, ''))
  const name = box('name'), phone = box('phone'), email = box('email'), number = fullNumber(phone), text = (typed.text ?? '').split(/\r\n?|\n/).map(oneLine).join('\n').trim()
  // The name is what staff see in the list, so there has to be something to see.
  if (!name.replace(/\p{DI}/gu, '')) errors.name = 'Please tell us your name.'
  else if (name.length > 120) errors.name = 'That name is too long.'
  if (!phone && !email) errors.phone = 'Please give us a phone number or an e-mail address, so that we can answer.'
  if (phone && !number) errors.phone = moreThanOne(phone) ? 'Please give one phone number only, without an extension.' : CHECK_PHONE
  if (email && (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))) errors.email = 'Please check the e-mail address.'
  if (!text) errors.text = 'Please tell us what happened.'
  else if (text.length > 4000) errors.text = 'Please keep it under 4,000 characters.'
  return Object.keys(errors).length ? { errors } : { data: { name, phone: number && `+${number}`, email: email || null, orderNumber: box('orderNumber').slice(0, 40) || null, text } }
}
