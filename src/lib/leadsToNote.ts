import type { Payload } from 'payload'
import { addressesNow, entryAt, filesAmong, redirectsNow } from './addresses'
import { headingOf } from './heading'
import { isWeb, leadsTo, linkProblem, numberIn, pathOnly, tidyLink } from './links'
import { isFile } from './redirects'

/** For whoever types a link: where it leads just now, in one sentence. `ok` is false as long as visitors do not get it to see. */
export async function noteOn(payload: Payload, typed: string): Promise<{ ok: boolean; says: string }> {
  const link = tidyLink(typed), problem = linkProblem(link), said = (ok: boolean, says: string) => ({ ok, says })
  if (problem !== true) return said(false, problem)
  if (isWeb(link)) return said(true, `Leads to another website, ${new URL(link).hostname}.`)
  if (!link.startsWith('/')) return said(true, link.startsWith('mailto:') ? 'Opens a mail.' : link.startsWith('tel:') ? `Starts a call to ${numberIn(link)}.` : 'Leads to a place on the same page.')
  const path = pathOnly(link), [live, rules, files] = await Promise.all([addressesNow(payload), redirectsNow(payload), filesAmong(payload, [path])]), to = leadsTo(link, { live, rules, files })
  if (to) {
    const on = pathOnly(to), entry = isWeb(to) ? null : await entryAt(payload, on), name = entry ? `“${headingOf(entry)}”` : on
    return said(true, on === path ? `Leads to ${name}.` : entry ? `Leads to ${name}, which is now at ${on}.` : `Leads to ${on}.`)
  }
  if (isFile(path)) return said(false, `There is no file at ${path}. Lead to a page of this site instead.`)
  const waiting = await entryAt(payload, path)
  return said(false, waiting ? `“${headingOf(waiting, path)}” is not published yet. Until it is, this link is left out.` : `There is no page at ${path}. As long as there is none, this link is left out.`)
}
