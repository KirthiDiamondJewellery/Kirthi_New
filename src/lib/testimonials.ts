/** A person's words appear only once they have agreed; a press mention only with the address where it was printed. */
type Quote = { kind?: string | null; consentConfirmed?: boolean | null; link?: string | null; source?: string | null }

const printed = (q: Quote) => /^https?:\/\/\S+$/.test(q.link ?? '')
export const maySpeak = (q: Quote) => (q.kind === 'press' ? printed(q) : q.consentConfirmed === true)

/** What is missing before this can be shown, in words for staff, or null. */
export const quoteProblem = (q: Quote): string | null =>
  maySpeak(q) ? null : q.kind === 'press' ? `“${q.source}” needs a link to where it was printed.` : `“${q.source}” has not agreed to be quoted. Tick “The person has agreed to be quoted” on the testimonial once they have.`

/** The testimonials a document shows, wherever they sit in it. */
export function testimonialsIn(value: unknown, out = new Set<number>()): number[] {
  if (Array.isArray(value)) value.forEach((v) => testimonialsIn(v, out))
  else if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>
    if (o.blockType === 'testimonial' && o.hidden !== true) {
      const t = o.testimonial as number | { id?: number } | null
      const id = typeof t === 'object' ? t?.id : t
      if (id) out.add(Number(id))
    }
    Object.values(o).forEach((v) => testimonialsIn(v, out))
  }
  return [...out]
}
