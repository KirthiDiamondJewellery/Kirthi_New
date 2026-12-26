import type { Payload, PayloadRequest } from 'payload'
import { isEditorOrOwner } from '@/access'
import type { Media } from '@/payload-types'
import { collectUploads } from './collectUploads'
import { indiaDate } from './india'
import { mediaUsages, type Usage } from './mediaUsage'

type Told = 'bridal-stories' | 'case-studies'
type Id = number | string

/** Every picture and film an entry shows or has shown before, with the still of each film and the original of each picture that was extended. */
async function picturesOf(payload: Payload, collection: Told, id: Id): Promise<Media[]> {
  const { fields } = payload.collections[collection].config
  const now = await payload.findByID({ collection, id, depth: 0, trash: true, overrideAccess: true })
  const { docs } = await payload.findVersions({ collection, where: { parent: { equals: id } }, depth: 0, limit: 0, pagination: false, trash: true, overrideAccess: true })
  const read = async (ids: unknown[]) => (ids.length ? (await payload.find({ collection: 'media', where: { id: { in: [...new Set(ids)] } }, depth: 0, limit: 0, pagination: false, overrideAccess: true })).docs : [])
  const shown = await read([now, ...docs.map((v) => v.version)].flatMap((d) => collectUploads(fields, d as unknown as Record<string, unknown>)))
  const beneath = await read(shown.flatMap((m) => [m.poster, m.sourceOriginal]).filter((i) => i && !shown.some((m) => m.id === i)))
  return [...shown, ...beneath]
}

/** The pictures of an entry that the site shows in another place too, and where. Whether they go as well is for a person to decide. */
export async function shownElsewhere(payload: Payload, collection: Told, id: Id): Promise<{ picture: Media; places: Usage[] }[]> {
  const pictures = await picturesOf(payload, collection, id), used = await mediaUsages(payload, pictures.map((p) => p.id))
  const other = (u: Usage) => u.published && !(u.area === collection && String(u.id) === String(id))
  return pictures.map((picture) => ({ picture, places: (used.get(String(picture.id)) ?? []).filter(other) }))
}

const says = (message: string, status: number) => Response.json({ errors: [{ message }] }, { status })

/**
 * A client takes back their consent. The entry leaves the site at once, and with it every picture and film of it that
 * stands nowhere else: from then on not even its own address answers a visitor. The entry and the paper stay in the
 * admin, because the house has to be able to show what was agreed, and until when. An entry in the trash is off the site
 * already, but its photographs are not, so this is heard for it as well. Asked again it goes on where it broke off.
 */
export async function takeBackConsent(req: PayloadRequest, collection: Told): Promise<Response> {
  const { payload } = req, id = String(req.routeParams?.id)
  if (!isEditorOrOwner({ req })) return says('An editor or the owner does this. Tell one of them now, or call the boutique.', 403)
  const entry = await payload.findByID({ collection, id, depth: 0, draft: true, trash: true, overrideAccess: true, disableErrors: true })
  if (!entry) return says('This entry is not there any more.', 404)

  // The page goes first. Whatever fails after this, nobody can open it any more. The day stays the one on which it was first said.
  req.context.takenBack = true
  await payload.update({ collection, id, data: { consent: { ...entry.consent, takenBackOn: entry.consent?.takenBackOn ?? `${indiaDate(new Date())}T12:00:00.000Z` }, _status: 'draft' }, trash: true, req, overrideAccess: true })
  delete req.context.takenBack

  const failed: string[] = []
  let off = 0
  for (const { picture, places } of await shownElsewhere(payload, collection, id)) {
    if (places.length || picture.withheld) continue
    try {
      await payload.update({ collection: 'media', id: picture.id, data: { withheld: true }, req, overrideAccess: true })
      off++
    } catch (e) {
      payload.logger.error({ err: (e as Error).message, picture: picture.id }, 'A picture could not be taken off the site.')
      failed.push(`“${picture.filename}”`)
    }
  }
  if (failed.length) return says(`The page is off the site. These pictures could not be taken off with it: ${failed.join(', ')}. Try once more, or open each in the media library and tick “Take it off the site”.`, 500)
  return Response.json({ off })
}
