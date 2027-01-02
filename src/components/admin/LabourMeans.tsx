'use client'

import { useFormFields } from '@payloadcms/ui'
import { aGram, inr } from '@/lib/pricing'

/** Beneath the number of the labour: what it means in the way that is chosen beside it. Before anything is typed, an example says it. */
export function LabourMeans() {
  const typed = useFormFields(([f]) => Number(f.labour?.value) || 0), by = useFormFields(([f]) => f.labourBy?.value)
  const say = (example: number, means: (n: number) => string) => `${typed || example} means ${means(typed || example)}`
  return (
    <div className="field-description" role="status">
      {by === 'percent' ? say(14, (n) => `${n} per cent of today’s gold.`) : by === 'gram' ? say(850, (n) => `${aGram(n)} for each gram of gold that is charged.`) : typed && typed < 100 ? 'In rupees, for the whole piece.' : say(11200, (n) => `${inr(n)} for the whole piece.`)}
    </div>
  )
}
export default LabourMeans
