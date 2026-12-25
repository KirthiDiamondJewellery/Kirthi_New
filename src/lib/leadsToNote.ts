import type { Payload } from 'payload'
import { addressesNow, entryAt, redirectsNow } from './addresses'
import { headingOf } from './heading'
import { isAddress, isWeb, leadsTo, NO_ADDRESS, pathOnly, tidyLink } from './links'

/** For whoever types a link: where it leads just now, in one sentence. `ok` is false as long as visitors do not get it to see. */
export async function noteOn(payload: Payload, typed: string): Promise<{ ok: boolean; says: string }> {
  const link = tidyLink(typed), said = (ok: boolean, says: string) => ({ ok, says })
  if (!isAddress(link)) return said(false, NO_ADDRESS)
  if (isWeb(link)) return said(true, `Leads to another website, ${new URL(link).hostname}.`)
  if (!link.startsWith('/')) return said(true, link.startsWith('mailto:') ? 'Opens a mail.' : link.startsWith('tel:') ? 'Starts a call.' : 'Leads to a place on the same page.')
  const path = pathOnly(link), [live, rules] = await Promise.all([addressesNow(payload), redirectsNow(payload)]), to = leadsTo(link, { live, rules })
  if (to) {
    const on = pathOnly(to), entry = isWeb(to) ? null : await entryAt(payload, on), name = entry ? `“${headingOf(entry)}”` : on
    return said(true, on === path ? `Leads to ${name}.` : entry ? `Leads to ${name}, which is now at ${on}.` : `Leads to ${on}.`)
  }
  const waiting = await entryAt(payload, path)
  return said(false, waiting ? `“${headingOf(waiting, path)}” is not published yet. Until it is, this link is left out.` : `There is no page at ${path}. As long as there is none, this link is left out.`)
}
