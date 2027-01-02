import type { DefaultServerCellComponentProps } from 'payload'
import { indiaDate, momentInWords } from '@/lib/india'
import type { Complaint } from '@/payload-types'

const DAY = 24 * 3600_000
/** What the rules ask of the house for one complaint: a copy to the person within 48 hours, then an answer within a month. */
export function timeLeft(c: Pick<Complaint, 'state' | 'receivedAt' | 'copySentAt' | 'settleBy'>, now = new Date()) {
  if (c.state === 'settled' || !c.receivedAt || !c.settleBy) return null
  if (!c.copySentAt) return `Confirm by ${momentInWords(new Date(Date.parse(c.receivedAt) + 2 * DAY).toISOString())}`
  const days = Math.round((Date.parse(indiaDate(new Date(c.settleBy))) - Date.parse(indiaDate(now))) / DAY), counted = `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'}`
  return days > 0 ? `${counted} left` : days ? `${counted} late` : 'To be settled today'
}
/** The column “Time left” in the list of complaints. Payload draws such a column in the form too, where there is no row. */
export const DaysLeft = ({ rowData }: Partial<DefaultServerCellComponentProps>) => (rowData ? timeLeft(rowData as Complaint) : null)
export default DaysLeft
