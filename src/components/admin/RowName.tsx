'use client'
import { useRowLabel } from '@payloadcms/ui'
import { useEffect, useState } from 'react'

const day = (v: string) => (/^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : v)

type Held = { id: number | string; alt?: string | null; filename?: string | null; thumbnailURL?: string | null }

/**
 * What a folded row is called: its own first words, or its number while it is empty. One that holds a photograph shows it, and is
 * known by what the library says of it until it has words of its own. Otherwise eight rows of a gallery are all called the same,
 * and whoever drags one to another place cannot see which it was.
 */
export function RowName({ label, from, picture }: { label: string; from: string[]; picture?: string }) {
  const { data, rowNumber } = useRowLabel<Record<string, unknown> | undefined>()
  const id = picture ? data?.[picture] : undefined, [found, setFound] = useState<Held>()
  useEffect(() => {
    if (typeof id !== 'number' && typeof id !== 'string') return
    let here = true
    fetch(`/api/media/${id}?depth=0`).then((r) => (r.ok ? r.json() : null)).then((m: Held | null) => { if (here && m) setFound(m) }, () => {})
    return () => { here = false }
  }, [id])
  const held = found && String(found.id) === String(id) ? found : undefined
  const words = from.map((name) => [data?.[name]].flat().filter((v): v is string => typeof v === 'string' && v.trim() !== '').map(day).join(', ')).find(Boolean) || held?.alt || held?.filename
  return (
    <span className="kd-row">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {held?.thumbnailURL ? <img src={held.thumbnailURL} alt="" /> : null}
      <span>{words ? (words.length > 60 ? `${words.slice(0, 57).trimEnd()}…` : words) : `${label} ${(rowNumber ?? 0) + 1}`}</span>
    </span>
  )
}
export default RowName
