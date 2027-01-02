import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { sql } from '@payloadcms/db-postgres/drizzle'
import type { CollectionAfterChangeHook, CollectionBeforeChangeHook, Endpoint, PayloadRequest } from 'payload'
import { roleOf } from '@/access'
import { refresh } from '@/hooks/revalidate'
import type { Document } from '@/payload-types'
import { ENDING, openToAll } from './certificates'
import { readPaper } from './closedStore'
import { idOf } from './eachBox'
import { folder, inWords } from './storage'
import { hasStore } from './stores'

type Db = { drizzle: { execute: (q: unknown) => Promise<{ rows: unknown[] }> } }
type Section = { blockType?: string; hidden?: boolean | null; file?: unknown }

/** Whether something that is on the site names this certificate: a piece, or a panel in the sections of any page. The sections lie together in one column, and the database looks through them itself. */
async function named(req: PayloadRequest, id: number): Promise<boolean> {
  const { payload } = req
  const { totalDocs } = await payload.count({ collection: 'pieces', where: { and: [{ _status: { equals: 'published' } }, { certificateFile: { equals: id } }] }, overrideAccess: true, req })
  if (totalDocs) return true
  const lists = payload.config.collections.filter((c) => c.versions?.drafts && c.flattenedFields.some((f) => f.name === 'layout' && f.type === 'blocks'))
  const within = sql`jsonb_path_exists(layout, '$[*] ? (@.blockType == "certificate" && !(@.hidden == true) && @.file == $id)', ${JSON.stringify({ id })}::jsonb)`
  const asked = lists.map((c) => sql`(SELECT 1 FROM ${sql.identifier(c.slug.replaceAll('-', '_'))} WHERE _status = 'published' ${c.trash ? sql`AND deleted_at IS NULL` : sql``} AND ${within} LIMIT 1)`)
  if ((await (payload.db as unknown as Db).drizzle.execute(sql.join(asked, sql` UNION ALL `))).rows.length) return true
  const home = await payload.findGlobal({ slug: 'home', depth: 0, select: { layout: true }, overrideAccess: true, req })
  return ((home.layout ?? []) as Section[]).some((s) => s.blockType === 'certificate' && !s.hidden && idOf(s.file) === id)
}

const CLOSED = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff' }
const refused = (why: string, status: number) => { const answer = inWords(why, status); for (const [k, v] of Object.entries(CLOSED)) answer.headers.set(k, v); return answer }

/**
 * The door for visitors to the file of a certificate. It gives one out only while the paper is a certificate, an editor or the
 * owner has ticked that visitors may open it, and something on the site names it. Everything else gets one and the same
 * answer, so nobody learns here which papers there are. The file comes from where it lies, the locked store or a folder,
 * and its name stays inside: it may be that of a client.
 */
export const certificateForAll: Endpoint = { path: '/:id/certificate', method: 'get', custom: { forVisitors: true }, handler: async (req) => {
  const { payload } = req, typed = String(req.routeParams?.id), id = /^\d{1,9}$/.test(typed) ? Number(typed) : 0
  const paper = id ? await payload.findByID({ collection: 'documents', id, depth: 0, disableErrors: true, overrideAccess: true, req }) as Document | null : null
  if (!paper?.filename || !openToAll(paper) || !(await named(req, id))) return refused('This certificate cannot be opened here. Please ask us for it.', 404)
  const headers = new Headers({ ...CLOSED, 'Content-Type': paper.mimeType!, 'Content-Disposition': `inline; filename="certificate.${ENDING[paper.mimeType!]}"` })
  const wrong = () => refused('This certificate cannot be opened at the moment. Please try again in a few minutes, or ask us for it.', 503)
  if (!hasStore('documents')) {
    const data = await readFile(join(folder('documents'), paper.filename)).catch((e: Error) => payload.logger.error({ err: e.message }, 'A certificate could not be read.'))
    return data ? new Response(new Uint8Array(data), { headers }) : wrong()
  }
  const file = (await readPaper(req, { doc: paper as never, headers: new Headers(), params: { collection: 'documents', filename: paper.filename } })) as Response
  if (![200, 206].includes(file.status)) return file.status === 416 ? refused('There is no such part of this certificate.', 416) : wrong()
  // Only these. The store also names the file and the folder it lies in.
  for (const h of ['Content-Length', 'Content-Range', 'Accept-Ranges']) { const v = file.headers.get(h); if (v) headers.set(h, v) }
  return new Response(file.body, { status: file.status, headers })
} }

/** Another kind of paper, or another file in its place that no editor has seen, is not what was opened to visitors. */
export const tickFalls: CollectionBeforeChangeHook = ({ data, req }) => ({ ...data, visitorsMayOpen: Boolean(data.visitorsMayOpen) && data.kind === 'Certificate' && !(req.file && roleOf(req) === 'contributor') })
/** A page that names it shows its button, or loses it, at once. */
export const tickSeen: CollectionAfterChangeHook = async ({ doc, previousDoc }) => { if (doc.visitorsMayOpen || previousDoc?.visitorsMayOpen) await refresh(); return doc }
