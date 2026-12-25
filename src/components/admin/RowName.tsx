'use client'
import { useRowLabel } from '@payloadcms/ui'

const day = (v: string) => (/^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : v)

/** What a folded row is called: its own first words, or its number while it is empty. */
export function RowName({ label, from }: { label: string; from: string[] }) {
  const { data, rowNumber } = useRowLabel<Record<string, unknown> | undefined>()
  const words = from.map((name) => [data?.[name]].flat().filter((v): v is string => typeof v === 'string' && v.trim() !== '').map(day).join(', ')).find(Boolean)
  return <span>{words ? (words.length > 60 ? `${words.slice(0, 57).trimEnd()}…` : words) : `${label} ${(rowNumber ?? 0) + 1}`}</span>
}
export default RowName
