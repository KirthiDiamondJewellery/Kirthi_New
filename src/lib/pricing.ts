import { dayName, ratesToday, type Rates, type StoredRate } from './goldRate'

/** How a jeweller names the making charge: one amount, so much for each gram of the gold that is charged, or a per cent of what that gold costs. A piece on which nothing is said of it has one amount. */
export type LabourBy = 'amount' | 'gram' | 'percent'
export type Priced = { goldWeight?: number | null; goldPurity?: string | null; diamondValue?: number | null; colouredStoneValue?: number | null; labour?: number | null; labourBy?: LabourBy | null; hallmarkCharge?: number | null; stones?: unknown[] | null }
export type Price = { gold: number; subtotal: number; gst: number; total: number; lines: { label: string; amount: number }[] }

const rupees = (n: number) => Math.round(n)

/** What gold of each purity holds in a thousand parts. */
const FINE = { '9kt': 375, '14kt': 585, '18kt': 750, '20kt': 833, '22kt': 916, '23kt': 958, '24kt': 995 }
type Purity = keyof typeof FINE
export const PURITIES = Object.keys(FINE) as Purity[], NO_GOLD = 'none'
/** The one that is chosen beforehand in the admin. */
export const USUAL_PURITY = '18kt'
const isPurity = (p?: string | null): p is Purity => Boolean(p && p in FINE)
/** "18 carat (750)", wherever it is read: in the admin, on the page, in the price and on the papers. */
export const purityInWords = (p?: string | null) => (isPurity(p) ? `${p.slice(0, -2)} carat (${FINE[p]})` : null)
/** Three purities have a rate of the day. A piece of another needs a fixed price. */
const RATED: Partial<Record<Purity, keyof Rates>> = { '18kt': 'rate18', '22kt': 'rate22', '24kt': 'rate24' }
export const isRated = (p?: string | null) => isPurity(p) && Boolean(RATED[p])
export const perGram = (p?: string | null, rates?: Rates | null) => (isPurity(p) && RATED[p] && rates?.[RATED[p]]) || null

/** Stones are listed, and nobody has said what they are worth. A typed 0 says it: they are in the labour charge, or have no value of their own. */
export const stonesForgotten = (p: Priced) => Boolean(p.stones?.length) && p.diamondValue == null && p.colouredStoneValue == null

const LABOUR_ONE = 'One amount, in rupees'
export const LABOUR_MOST = 300, LABOUR_WAYS: { label: string; value: LabourBy }[] = [{ label: LABOUR_ONE, value: 'amount' }, { label: 'Rupees for each gram of gold', value: 'gram' }, { label: 'Per cent of the gold', value: 'percent' }]
/** Hardly anybody makes jewellery for less than this for a gram. */
const LABOUR_LEAST = 100
const fromGold = (p: Priced) => p.labourBy === 'gram' || p.labourBy === 'percent'
const LABOUR_NO_GOLD = `Labour is reckoned from the gold, and there is no gold in this piece. Choose “${LABOUR_ONE}”, and write the amount.`
/** Why the labour cannot be reckoned in the way that is chosen on the piece, whatever the rate of the day, or nothing. */
export const labourLost = (p: Priced) => (!fromGold(p) ? null : p.goldPurity === NO_GOLD ? LABOUR_NO_GOLD : p.labour == null ? 'It is chosen how the labour is reckoned, and its number is missing. Write it, or 0 if there is none.' : p.labour < 0 || (p.labourBy === 'percent' && p.labour > LABOUR_MOST) ? 'The number of the labour cannot be right.' : null)
/** The same of a piece that is being saved, where a fixed price stands in the way as well: nothing would show that the other way does nothing. */
export const labourRefused = (p: Priced & { price?: number | null }) => (!fromGold(p) ? null : p.goldPurity === NO_GOLD ? LABOUR_NO_GOLD : p.price ? `A fixed price is set, so nothing is reckoned from the gold. Choose “${LABOUR_ONE}”, or empty the fixed price.` : null)
/** An amount for one gram can have paise. */
export const aGram = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`
/** The labour of a piece in whole rupees, with the words for it. `gold` is the amount in the line for its gold, so that a client can check a per cent of it with a pencil. */
export function labourOf(p: Priced, gold: number): { label: string; amount: number } | null {
  if (labourLost(p)) return null
  const n = p.labour ?? 0, of = (amount: number) => rupees(Number(amount.toPrecision(12)))
  return p.labourBy === 'gram' ? { label: `Labour, ${aGram(n)} a gram`, amount: of(n * (p.goldWeight ?? 0)) } : p.labourBy === 'percent' ? { label: `Labour, ${n}% of the gold`, amount: of((gold * n) / 100) } : { label: 'Labour', amount: rupees(n) }
}
/** Labour far above or below what is usual may be a slip of the finger, or the number of another way. It is asked about and never refused. */
export function labourDoubt(p: Priced & { price?: number | null }, rates: Rates | null | undefined): string | null {
  const n = p.labour ?? 0, gram = perGram(p.goldPurity, rates), asks = (says: string) => `Labour is ${says}. Is that right?`
  if (!n || p.price || labourLost(p)) return null
  // The number for one gram, or a small part of it, with the way for the whole piece beside it: nearly all of the labour would be missing from the price.
  if (!fromGold(p)) { const each = p.goldPurity !== NO_GOLD && p.goldWeight ? n / p.goldWeight : LABOUR_LEAST; return each < LABOUR_LEAST ? asks(`${aGram(n)} for the whole piece, which is ${aGram(each)} for each gram of gold`) : null }
  if (p.labourBy === 'percent') return n > 60 || n < 1 ? asks(`${n} per cent of the gold`) : null
  return n < LABOUR_LEAST ? asks(`${aGram(n)} for each gram of gold`) : gram && n > gram ? asks(`${aGram(n)} for each gram, and a gram of this gold costs ${inr(gram)} today`) : null
}
/** Polki is a diamond that is not cut. */
export const isDiamond = (stone?: string | null) => /diamond|\bpolkis?\b/i.test(stone ?? '')
/** What a price that is shown leaves out, because its box is empty. A piece can have no labour, or stones of no value, so it is asked about, and a 0 answers. */
export function leftOut(p: Priced & { price?: number | null }): string | null {
  const weighed = p.goldPurity === NO_GOLD || (p.goldWeight ?? 0) > 0, stones = (p.stones ?? []) as { type?: string | null }[]
  if (p.price || !weighed || stonesForgotten(p) || labourLost(p)) return null
  const empty = [p.diamondValue == null && stones.some((s) => isDiamond(s.type)) && 'Diamonds', p.colouredStoneValue == null && stones.some((s) => s.type && !isDiamond(s.type)) && 'Coloured stones', p.labour == null && 'Labour'].filter((s) => typeof s === 'string')
  return empty.length ? `Nothing is written under ${empty.join(' and ')}, so the price leaves that out. Write the amount, or 0 if there is none.` : null
}

/**
 * The price of a piece: its gold at the day's rate, plus its diamonds, its coloured stones, labour and hallmarking as
 * entered by the house, plus GST. Returns nothing when there is nothing to price, so no page ever shows a price of
 * zero or a price built on a missing rate. Nor one that is too low because the weight of the gold, the value of the
 * stones or the number of the labour was forgotten.
 */
export function priceOf(piece: Priced, rates: Rates | null | undefined, gstPercent: number): Price | null {
  const weight = piece.goldWeight ?? 0, rate = perGram(piece.goldPurity, rates)
  if (piece.goldPurity === NO_GOLD ? weight > 0 : weight <= 0 || !rate) return null
  if (stonesForgotten(piece)) return null
  const gold = rate ? rupees(weight * rate) : 0, labour = labourOf(piece, gold)
  if (!labour) return null
  const lines = [
    { label: `Gold, ${weight} g of ${purityInWords(piece.goldPurity)}`, amount: gold },
    { label: 'Diamonds', amount: rupees(piece.diamondValue ?? 0) },
    { label: 'Coloured stones', amount: rupees(piece.colouredStoneValue ?? 0) },
    labour,
    { label: 'Hallmarking', amount: rupees(piece.hallmarkCharge ?? 0) },
  ].filter((l) => l.amount > 0)
  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0)
  if (subtotal <= 0) return null
  const gst = rupees((subtotal * gstPercent) / 100)
  if (gst > 0) lines.push({ label: `GST at ${gstPercent}%`, amount: gst })
  const total = subtotal + gst
  return { gold, subtotal, gst, total, lines }
}

type Offered = Priced & { price?: number | null; availability?: string | null; sellingMode?: string | null; huid?: string | null; hallmarkExempt?: string | null; liesAt?: unknown; isRing?: boolean | null; sizes?: string | null; ringInside?: number | null; promiseDays?: number | null }
const NO_WEIGHT = 'The gold weight is missing. Without it the price would be too low, so no price is shown.', NO_PRICE = 'There is no price.'
const NO_STONES = 'The value of the stones is missing. Without it the price would be too low, so none is shown. If the stones are in the labour charge, enter 0.'
const NO_PURITY = 'The purity of the gold is missing.', GOLD_OR_NOT = 'A gold weight is entered, and the purity says that there is no gold in this piece. Correct one of the two.'
/** What a piece still lacks before it can be bought online, as sentences for the house. That there is no rate today is not among them: nobody can put that right on the piece. */
export function gapsOf(p: Offered, rates: Rates | null | undefined): string[] {
  const lost = p.price ? null : labourLost(p), made = p.availability === 'made-to-order', gold = p.goldPurity !== NO_GOLD, weighed = (p.goldWeight ?? 0) > 0, value = p.price ? goldValue(p, rates) : null
  return [
    !made && gold && !p.huid && !p.hallmarkExempt && 'The HUID is missing.',
    weighed && !gold ? GOLD_OR_NOT : weighed && !p.goldPurity ? NO_PURITY : !p.price && (gold && !weighed ? NO_WEIGHT : !lost && !(gold ? isRated(p.goldPurity) : priceOf({ ...p, stones: null }, null, 0)) && NO_PRICE),
    !p.price && stonesForgotten(p) && NO_STONES,
    lost,
    value && value > p.price! && `The fixed price is lower than the value of its gold today (${inr(value)}).`,
    !made && !p.liesAt && 'It is not said which boutique has it.',
    !made && p.isRing && !(p.sizes?.trim() && p.ringInside) && 'The ring size or the inner diameter is missing.',
    made && !p.promiseDays && 'The number of days is missing: from payment to delivery.',
  ].filter((s) => typeof s === 'string')
}

/** What the gold in a piece is worth today. In a purity without a rate of its own it is worth its share of pure gold. Nothing when that cannot be told. */
export function goldValue({ goldWeight, goldPurity: p }: Priced, rates: Rates | null | undefined): number | null {
  if (!rates || !goldWeight || !isPurity(p)) return null
  return rupees(goldWeight * (perGram(p, rates) ?? (rates.rate22 / FINE['22kt']) * FINE[p]))
}

/** A fixed price, which holds the GST already, taken apart: what it is before GST, in whole rupees and never more than the price, and the GST. */
export function fixedParts(total: number, gstPercent: number): { taxable: number; gst: number } {
  const taxable = Math.min(total, rupees(total / (1 + gstPercent / 100)))
  return { taxable, gst: total - taxable }
}

export const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n)

const SMALL = ' one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
const COUNT: [number, string][] = [[10_000_000, 'crore'], [100_000, 'lakh'], [1000, 'thousand'], [100, 'hundred']]
const counted = (n: number): string => {
  const parts = COUNT.flatMap(([size, name]) => { const many = Math.floor(n / size); n %= size; return many ? [`${counted(many)} ${name}`] : [] })
  const last = n < 20 ? SMALL[n] : [TENS[Math.floor(n / 10)], SMALL[n % 10]].filter(Boolean).join('-')
  return [parts.join(' '), last].filter(Boolean).join(' and ')
}
/** An amount as it is spoken in India: “Two lakh forty-six thousand one hundred rupees”. A figure too many is noticed there first. */
export function inWords(amount: number): string {
  const paise = Math.round(amount * 100), whole = Math.floor(paise / 100), rest = paise % 100
  const said = [whole && `${counted(whole)} ${whole === 1 ? 'rupee' : 'rupees'}`, rest && `${counted(rest)} paise`].filter(Boolean).join(' and ')
  return said.replace(/^./, (c) => c.toUpperCase())
}

/**
 * What the admin says beneath the figures of a piece while they are typed: the price its page shows today, how it is made
 * up, why there is none, and what keeps the piece from being bought online. `rate` is empty until the browser has it.
 * `sold` and `waits` (one sentence for each order that waits for its money) are what the orders know of the piece.
 */
export function priceToday({ sold, waits = [], ...piece }: Offered & { sold?: boolean; waits?: string[] }, rate: StoredRate | null, facts: { gstPercent?: number | null; idThreshold?: number | null }, now = new Date()) {
  const rates = rate ? ratesToday(rate, now) : null, worked = priceOf(piece, rates, facts.gstPercent ?? 3)
  const fixed = piece.price || null, shown = fixed ?? worked?.total ?? null
  const weighed = (piece.goldWeight ?? 0) > 0, noGold = piece.goldPurity === NO_GOLD, purity = purityInWords(piece.goldPurity)
  const limit = facts.idThreshold ?? 200000, byRate = !fixed && weighed && isRated(piece.goldPurity), lost = labourLost(piece)
  // Why there is no price is said more exactly above.
  const gaps = sold || piece.sellingMode === 'enquire' ? [] : gapsOf(piece, rates).filter((gap) => shown || ![NO_WEIGHT, NO_PRICE, NO_PURITY, GOLD_OR_NOT, NO_STONES, lost].includes(gap))
  const says = [
    ...(shown ? [] : [
      weighed && noGold && GOLD_OR_NOT,
      weighed && !noGold && !purity && 'Choose the purity of the gold to see the price.',
      weighed && purity && !byRate && `There is no rate of the day for ${purity}. Enter a fixed price.`,
      !weighed && !(noGold && lost) && (noGold ? 'Enter a value for stones or labour to see the price.' : 'Enter the gold weight to see the price. Without it the price would be too low, so none is shown.'),
      stonesForgotten(piece) && NO_STONES,
      lost,
    ]),
    !sold && labourDoubt(piece, rates),
    !sold && worked && leftOut(piece),
    byRate && rate && !rates && !stonesForgotten(piece) && !lost && (rate.rate22 ? 'The last gold rate is too old to make a price, so the site shows “Price on request”. Type today’s rate under The Boutique, Gold rate.' : 'No gold rate has been read yet, so the site shows “Price on request”. Enter one under The Boutique, Gold rate.'),
    fixed && `A fixed price is set, so the site shows ${inr(fixed)}${worked ? ' and the figures above are for your reference' : ''}.`,
    fixed && labourRefused(piece),
    shown && sold && 'The piece is sold, so its page shows no price.',
    waits.length && `${waits.join(' ')} ${waits.length > 1 ? 'They keep their own copies of the piece, and their prices.' : 'It keeps its own copy of the piece, and its price.'}`,
    shown && shown > limit && `Above ${inr(limit)}: the law asks for the buyer’s PAN.`,
    byRate && worked && rate?.rateDate && `Gold rate for ${dayName(rate.rateDate, now)}.`,
    gaps.length && `This piece can be seen, but not bought online: ${gaps.join(' ').replace(/^./, (c) => c.toLowerCase())}`,
  ].filter((s) => typeof s === 'string')
  return { shown, worked, says }
}
