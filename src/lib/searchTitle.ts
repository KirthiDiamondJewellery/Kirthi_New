/** What a search result shows of a title before it is cut. */
export const SHOWN = 60

/** A text as its words alone, so that “Kirthika” does not say “Kirthi”. */
const words = (s: string) => ` ${s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()} `
/** The two names of the house, from the site settings. */
export type House = { name: string; shortName?: string | null }

/**
 * The title of a page as a search result and the tab of a browser show it: its own words, then the name of the house, or its
 * short name where the full one does not fit. A title that says the name already, and the one written for the home page, stand alone.
 */
export function searchTitle(own: string, house: House, alone = false): string {
  const t = own.trim(), short = house.shortName?.trim()
  if (!t) return house.name
  const says = (name: string) => words(t).includes(words(name))
  if (alone || says(house.name)) return t
  const beside = (name: string) => (says(name) ? t : /[?!…]$/.test(t) ? `${t} ${name}` : `${t.replace(/[.\s]+$/, '')}. ${name}`), whole = beside(house.name)
  return whole.length > SHOWN && short && short.length < house.name.length ? beside(short) : whole
}

/** What to tell whoever writes a title: how long it is with everything the site adds, which of the two names that is, and what is cut. */
export function titleNote(own: string, house: House, alone = false): { ok: boolean; says: string } {
  const t = own.trim(), whole = searchTitle(own, house, alone), added = whole !== t, full = whole.endsWith(house.name)
  const name = `the ${full ? '' : 'short '}name of the house`, count = `Title: ${whole.length} of about ${SHOWN} characters${added ? `, with ${name}` : ''}`
  if (whole.length <= SHOWN) return { ok: true, says: added && !full ? `${count}, because the full one does not fit` : count }
  return added && t.length <= SHOWN
    ? { ok: true, says: `Title: ${t.length} characters, and ${whole.length} with ${name}. About ${SHOWN} are shown, so the name is cut.` }
    : { ok: false, says: `${count}. The end of your words is cut.` }
}
