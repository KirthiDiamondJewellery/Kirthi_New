'use client'

import { useFormFields } from '@payloadcms/ui'
import { useEffect, useState } from 'react'
import type { Fact } from '@/payload-types'
import type { StoredRate } from '@/lib/goldRate'
import { inr, inWords, type LabourBy, priceToday } from '@/lib/pricing'

const num = (f: { value?: unknown } | undefined) => (typeof f?.value === 'number' ? f.value : Number(f?.value) || 0)
/** Nothing is another answer than 0 where the value of the stones is asked for. */
const typed = (f: { value?: unknown } | undefined) => (f?.value == null || f.value === '' ? null : num(f))
const words = (f: { value?: unknown } | undefined) => String(f?.value ?? '')

/** Shows the worked-out price as the figures are typed, at the current gold rate, and what the piece still lacks before it can be bought online. */
export function PricePreview({ sold, waits }: { sold: boolean; waits: string[] }) {
  const piece = useFormFields(([f]) => ({
    goldWeight: num(f.goldWeight), goldPurity: words(f.goldPurity), diamondValue: typed(f.diamondValue), colouredStoneValue: typed(f.colouredStoneValue), labour: typed(f.labour), labourBy: words(f.labourBy) as LabourBy, hallmarkCharge: num(f.hallmarkCharge), price: num(f.price),
    stones: f.stones?.rows?.map((_, i) => ({ type: words(f[`stones.${i}.type`]) })), availability: words(f.availability), sellingMode: words(f.sellingMode), promiseDays: num(f.promiseDays), liesAt: Boolean(f.liesAt?.value), huid: words(f.huid), hallmarkExempt: words(f.hallmarkExempt), isRing: Boolean(f.isRing?.value), sizes: words(f.sizes), ringInside: num(f.ringInside),
  }))
  const [rate, setRate] = useState<StoredRate | null>(null)
  const [facts, setFacts] = useState<Partial<Fact>>({})
  useEffect(() => {
    const read = (slug: string) => fetch(`/api/globals/${slug}?depth=0`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    void read('gold-rate').then((j) => j && setRate(j))
    void read('facts').then((j) => j && setFacts(j))
  }, [])
  const { shown, worked, says } = priceToday({ ...piece, sold: sold && piece.availability !== 'made-to-order', waits }, rate, facts)
  return (
    <div className="kd-card" style={{ margin: '4px 0 20px', maxWidth: 520 }}>
      <h3>Price today {shown ? <b>{inr(shown)}</b> : null}</h3>
      {shown ? <p>{inWords(shown)}</p> : null}
      {worked ? (
        <ul>
          {worked.lines.map((l) => <li key={l.label}><a>{l.label}<span>{inr(l.amount)}</span></a></li>)}
          <li><a><strong>Total</strong><span><strong>{inr(worked.total)}</strong></span></a></li>
        </ul>
      ) : null}
      {says.map((s) => <p key={s}>{s}</p>)}
    </div>
  )
}
export default PricePreview
