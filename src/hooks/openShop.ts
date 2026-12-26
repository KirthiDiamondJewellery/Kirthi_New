import { APIError, type GlobalBeforeChangeHook, type GlobalConfig, type PayloadRequest } from 'payload'
import { lackOf, place, siteNow } from '@/lib/selling'
import type { Selling } from '@/payload-types'

/** On the real site online buying opens only when nothing is missing: a buyer has to know from whom he buys and what applies. In a trial no money moves, and it opens at once. */
async function complete(req: PayloadRequest, next: Partial<Selling>) {
  if (!next.on || place(process.env) === 'test') return
  const site = await siteNow(req.payload, new Date(), req)
  // What the tick was until now decides what is asked: an open shop may go on while next year's check is being made.
  const { missing } = await lackOf(req.payload, { ...site, s: { ...site.s, ...next, on: site.s.on } }, req)
  if (missing.length) throw new APIError(`Online buying cannot be open yet. ${missing.join(' ')} Put this right first. To save the rest now, take the tick away from “Online buying is open”.`, 400, { missing }, true)
}

/** What the site notes here itself, such as a test mail that has arrived, is never refused: it opens nothing. */
export const opensComplete: GlobalBeforeChangeHook = async ({ context, data, originalDoc, req }) => {
  if (context.internal !== true) await complete(req, { ...(originalDoc ?? {}), ...data })
  return data
}
/** An earlier version comes back without any rule being asked (see globalRestoreRules), and with it its tick. */
export const restoresComplete: NonNullable<NonNullable<GlobalConfig['hooks']>['beforeOperation']>[number] = async ({ args, global, operation, req }) => {
  if (operation === 'restoreVersion') await complete(req, (await req.payload.findGlobalVersionByID({ slug: global.slug as 'selling', id: args.id, depth: 0, req, overrideAccess: true })).version as Partial<Selling>)
  return args
}
