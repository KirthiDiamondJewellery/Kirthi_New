import { indiaDate } from './india'
import type { Site } from './orders/contract'
import { day } from './orders/words'
import { checkedUntil } from './selling'
import { street } from './text'

/** Who keeps what somebody sends with a form, and where: "Test House LLP, A street, Kochi 682001,". Before the legal name is entered the house stands there under its own name. */
export const keeper = ({ s, house }: { s: Pick<Site['s'], 'legalName' | 'headOffice'>; house: Pick<Site['house'], 'name'> }) => [s.legalName?.trim() || house.name, ...(s.headOffice?.trim() ? [`${street(s.headOffice)},`] : [])].join(', ')

/** The signed result of the yearly check (22.8), as long as it is valid. */
export function certificate({ s, url, now }: Pick<Site, 's' | 'url' | 'now'>): string | null {
  const until = checkedUntil(s, now), on = (iso?: string | null) => day(new Date(iso!))
  if (!until || indiaDate(until) < indiaDate(now)) return null
  return `We checked ${new URL(url).host} from ${on(s.checkFrom)} to ${on(s.checkTo)} against the Guidelines for Prevention and Regulation of Dark Patterns, 2023, from the piece page to payment, returns, complaints and consent. All points found were put right by ${on(s.checkFixed)}. To the best of our knowledge the site is free from dark patterns. Checked by ${s.checkedBy!.trim()}. Signed ${s.signedBy!.trim()}, ${on(s.signedOn)}. Valid until ${day(until)}.`
}
