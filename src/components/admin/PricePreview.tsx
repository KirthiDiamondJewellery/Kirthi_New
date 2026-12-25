'use client'

import { useFormFields } from '@payloadcms/ui'
import { useEffect, useState } from 'react'
import { ratesToday, type StoredRate } from '@/lib/goldRate'
import { inr, priceOf } from '@/lib/pricing'

const num = (f: { value?: unknown } | undefined) => (typeof f?.value === 'number' ? f.value : Number(f?.value) || 0)

/** Shows the worked-out price as the figures are typed, at the current gold rate. */
export function PricePreview() {
  const v = useFormFields(([f]) => ({ goldWeight: num(f.goldWeight), goldPurity: String(f.goldPurity?.value ?? ''), diamondValue: num(f.diamondValue), colouredStoneValue: num(f.colouredStoneValue), labour: num(f.labour), fixed: num(f.price) }))
  const [rate, setRate] = useState<StoredRate | null>(null)
  const [gst, setGst] = useState(3)
  useEffect(() => {
    fetch('/api/globals/gold-rate').then((r) => r.json()).then((j) => j.rate22 && setRate(j)).catch(() => {})
    fetch('/api/globals/facts').then((r) => r.json()).then((j) => typeof j.gstPercent === 'number' && setGst(j.gstPercent)).catch(() => {})
  }, [])
  const rates = rate ? ratesToday(rate) : null
  const price = priceOf(v, rates, gst)
  return (
    <div className="kd-card" style={{ margin: '4px 0 20px', maxWidth: 520 }}>
      <h3>Price today {price ? <b>{inr(v.fixed > 0 ? v.fixed : price.total)}</b> : null}</h3>
      {!rate ? <p>No gold rate has been read yet. Enter one under The Boutique, Gold rate.</p> : null}
      {rate && !rates ? <p>The last gold rate is too old to make a price, so the site shows &ldquo;Price on request&rdquo;. Type today&rsquo;s rate under The Boutique, Gold rate.</p> : null}
      {price ? (
        <ul>
          {price.lines.map((l) => <li key={l.label}><a>{l.label}<span>{inr(l.amount)}</span></a></li>)}
          <li><a><strong>Total</strong><span><strong>{inr(price.total)}</strong></span></a></li>
        </ul>
      ) : rates ? <p>Enter a gold weight, or a value for stones or labour, to see the price.</p> : null}
      {v.fixed > 0 ? <p>A fixed price is set, so the site shows {inr(v.fixed)} and the figures above are for your reference.</p> : null}
      {price?.needsId ? <p>Above Rs 2,00,000: the buyer&rsquo;s PAN or ID is taken at purchase.</p> : null}
      {rates && rate?.rateDate ? <p>Gold rate for {new Date(rate.rateDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}.</p> : null}
    </div>
  )
}
export default PricePreview
