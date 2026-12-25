/** What a search result shows of a title before it is cut. */
export const SHOWN = 60

/**
 * The title of a page as a search result and the tab of a browser show it: its own words, then the name of the house.
 * A title that says the name already, and the one written for the home page, stand alone.
 */
export function searchTitle(own: string, house: string, alone = false): string {
  const t = own.trim()
  if (!t) return house
  if (alone || t.toLowerCase().includes(house.trim().toLowerCase())) return t
  return /[?!…]$/.test(t) ? `${t} ${house}` : `${t.replace(/[.\s]+$/, '')}. ${house}`
}

/** What to tell whoever writes a title: how long it is with everything the site adds, and what is cut. */
export function titleNote(own: string, house: string, alone = false): { ok: boolean; says: string } {
  const whole = searchTitle(own, house, alone), added = whole !== own.trim(), short = `Title: ${whole.length} of about ${SHOWN} characters${added ? ', with the name of the house' : ''}`
  if (whole.length <= SHOWN) return { ok: true, says: short }
  return added && own.trim().length <= SHOWN
    ? { ok: true, says: `Title: ${own.trim().length} characters, and ${whole.length} with the name of the house. About ${SHOWN} are shown, so the name is cut.` }
    : { ok: false, says: `${short}. The end of your words is cut.` }
}
