import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { frame, kinds, settings } from './cms'
import { READY } from './kinds'
import { pageMeta } from './meta'

/** The list behind an address: that of a kind, or of the pieces that are ready. Without one there is nothing. */
const listAt = async (slug: string | null) => { const all = await kinds(), of = slug === null ? all?.ready : all?.kinds.find((k) => k.slug === slug); return all && of ? { all, of } : null }

/** When there is no such list just now, the Boutique is shown instead, for the time being: tomorrow there may be one again. */
export const listOr = async (slug: string | null) => (await listAt(slug)) ?? redirect('/shop')

export async function kindMeta(slug: string | null, page = 1): Promise<Metadata> {
  const found = await listAt(slug)
  if (!found) return {}
  const { of } = found, [s, shop] = await Promise.all([settings(), frame('shop')]), what = of.name === READY ? 'Pieces ready to take home' : of.name
  const noindex = !of.listed || shop?.seo?.noindex
  if (page > 1) return pageMeta(`${of.path}/page/${page}`, { title: `${of.name}, page ${page}`, description: `${what}, from ${s.name}, page ${page}.` }, { noindex })
  return pageMeta(of.path, { title: `${what}, with their prices`, description: of.words?.text || `${what}, from ${s.name}, with their prices.` }, { title: of.words?.seoTitle, description: of.words?.seoDescription, noindex })
}
