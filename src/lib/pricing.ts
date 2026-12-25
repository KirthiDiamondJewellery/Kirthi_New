import { dayName, ratesToday, type Rates, type StoredRate } from './goldRate'

export type Priced = { goldWeight?: number | null; goldPurity?: string | null; diamondValue?: number | null; colouredStoneValue?: number | null; labour?: number | null }
export type Price = { gold: number; subtotal: number; gst: number; total: number; lines: { label: string; amount: number }[] }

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
  return { gold, subtotal, gst, total, lines }
}

export const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n)

/**
 * What the admin says beneath the figures of a piece while they are typed: the price its page shows today, how it is made
 * up, and why there is none. `rate` is empty until the browser has it.
 */
export function priceToday(piece: Priced & { price?: number | null; availability?: string | null }, rate: StoredRate | null, facts: { gstPercent?: number | null; idThreshold?: number | null }, now = new Date()) {
  const rates = rate ? ratesToday(rate, now) : null, worked = priceOf(piece, rates, facts.gstPercent ?? 3)
  const fixed = piece.price || null, shown = fixed ?? worked?.total ?? null
  const limit = facts.idThreshold ?? 200000, byRate = !fixed && (piece.goldWeight ?? 0) > 0
  const says = [
    byRate && !piece.goldPurity && 'Choose the purity of the gold to see the price.',
    byRate && rate && !rates && (rate.rate22 ? 'The last gold rate is too old to make a price, so the site shows “Price on request”. Type today’s rate under The Boutique, Gold rate.' : 'No gold rate has been read yet, so the site shows “Price on request”. Enter one under The Boutique, Gold rate.'),
    !shown && !byRate && 'Enter a gold weight, or a value for stones or labour, to see the price.',
    fixed && `A fixed price is set, so the site shows ${inr(fixed)}${worked ? ' and the figures above are for your reference' : ''}.`,
    shown && piece.availability === 'sold' && 'The piece is sold, so its page shows no price.',
    shown && shown > limit && `Above ${inr(limit)}: the buyer’s PAN or another ID is taken at purchase.`,
    byRate && worked && rate?.rateDate && `Gold rate for ${dayName(rate.rateDate, now)}.`,
  ].filter((s) => typeof s === 'string')
  return { shown, worked, says }
}
