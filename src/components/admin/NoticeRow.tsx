'use client'
import { useAllFormFields, useRowLabel } from '@payloadcms/ui'
import { type Notice, standing } from '@/lib/notices'

/** A folded row of the notices: its words, and when visitors see it. That hangs on the rows above it too, because only one is shown at a time. */
export function NoticeRow() {
  const { path, rowNumber = 0 } = useRowLabel(), [fields] = useAllFormFields(), list = path.replace(/\.\d+$/, '')
  const rows = Array.from({ length: rowNumber + 1 }, (_, i) => Object.fromEntries(['text', 'from', 'until', 'hidden'].map((box) => [box, fields[`${list}.${i}.${box}`]?.value])) as Notice)
  const { text } = rows[rowNumber], when = standing(rows, rowNumber, new Date())
  return <span className="kd-row"><span>{text?.trim() ? (text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text) : `Notice ${rowNumber + 1}`}</span>{when ? <em>{when}</em> : null}</span>
}
export default NoticeRow
