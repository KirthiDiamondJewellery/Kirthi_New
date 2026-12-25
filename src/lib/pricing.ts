import type { Rates } from './goldRate'

export type Priced = { goldWeight?: number | null; goldPurity?: string | null; diamondValue?: number | null; colouredStoneValue?: number | null; labour?: number | null }
export type Price = { gold: number; subtotal: number; gst: number; total: number; needsId: boolean; lines: { label: string; amount: number }[] }

/** Purchases above this value need the buyer's PAN or other ID recorded. The page of a piece reads the figure from the facts of the house (`idThreshold`). */
export const ID_THRESHOLD = 200000
const rupees = (n: number) => Math.round(n)

/**
 * The price of a piece: its gold at the day's rate, plus its diamonds, its coloured stones and labour as
 * entered by the house, plus GST. Returns nothing when there is nothing to price, so no page ever shows
 * a price of zero or a price built on a missing rate.
 */
export function priceOf(piece: Priced, rates: Rates | null | undefined, gstPercent: number): Price | null {
  const weight = piece.goldWeight ?? 0
  const rate = piece.goldPurity === '24kt' ? rates?.rate24 : piece.goldPurity === '22kt' ? rates?.rate22 : piece.goldPurity === '18kt' ? rates?.rate18 : undefined
  if (weight > 0 && !rate) return null
  const gold = weight > 0 ? rupees(weight * rate!) : 0
  const lines = [
    { label: `Gold, ${weight} g of ${piece.goldPurity}`, amount: gold },
    { label: 'Diamonds', amount: rupees(piece.diamondValue ?? 0) },
    { label: 'Coloured stones', amount: rupees(piece.colouredStoneValue ?? 0) },
    { label: 'Labour', amount: rupees(piece.labour ?? 0) },
  ].filter((l) => l.amount > 0)
  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0)
  if (subtotal <= 0) return null
  const gst = rupees((subtotal * gstPercent) / 100)
  if (gst > 0) lines.push({ label: `GST at ${gstPercent}%`, amount: gst })
  const total = subtotal + gst
  return { gold, subtotal, gst, total, needsId: total > ID_THRESHOLD, lines }
}

export const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n)
