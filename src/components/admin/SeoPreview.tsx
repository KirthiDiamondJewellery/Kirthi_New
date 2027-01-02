import type { UIFieldServerProps } from 'payload'
import { PREFIX } from '@/lib/addresses'
import { siteOrigin } from '@/lib/site'
import { SearchPreview } from './SearchPreview'

/** How a page will look in a search result. The name of the house and its address are the ones the site itself uses. */
export async function SeoPreview({ payload, collectionSlug }: Partial<UIFieldServerProps>) {
  const { name, shortName } = await payload!.findGlobal({ slug: 'site-settings', depth: 0 })
  const origin = siteOrigin()
  return <SearchPreview house={{ name, shortName }} host={origin ? new URL(origin).host.replace(/^www\./, '') : name} before={PREFIX[collectionSlug as keyof typeof PREFIX] ?? '/'} home={!collectionSlug} />
}
