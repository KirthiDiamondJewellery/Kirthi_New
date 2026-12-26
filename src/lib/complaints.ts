import { indiaDate, noonOf } from './india'
import type { ComplaintChanged, NewComplaint } from './orders/contract'
import { newReference } from './orders/rules'

/** The same day of the next month in India, or its last day where that month is shorter. */
export function monthLater(from: Date) {
  const [y, m, d] = indiaDate(from).split('-').map(Number), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return noonOf(new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10))
}

/** Every complaint gets a number and its dates, whoever types it in. The rest of this file is not built yet (builder C). */
export const newComplaint: NewComplaint = ({ data, operation, originalDoc }) => {
  const now = new Date(), settledAt = data.state === 'settled' ? (originalDoc?.settledAt ?? now.toISOString()) : null
  if (operation === 'update') return { ...data, settledAt }
  const told = new Date(data.receivedAt || now), received = told > now ? now : told
  // The box itself says that this is no date.
  if (Number.isNaN(told.getTime())) return data
  return { ...data, number: newReference(), receivedAt: received.toISOString(), settleBy: monthLater(received), settledAt }
}

/** Will write the mails: the copy and the one to the house for a new complaint, the answer when it is settled. Until it is built nothing is sent, and `copySentAt` stays empty. */
export const complaintChanged: ComplaintChanged = ({ doc }) => doc
