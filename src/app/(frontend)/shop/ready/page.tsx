import { KindList } from '@/components/Lists'
import { kindMeta, listOr } from '@/lib/kindPage'

export const generateMetadata = async () => kindMeta(null)

/** The pieces that can be taken home today, while others are made to order. */
export default async function ReadyPage() {
  return <KindList {...await listOr(null)} page={1} />
}
