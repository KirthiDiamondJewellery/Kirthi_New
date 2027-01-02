import type { SanitizedConfig } from 'payload'
import { whose } from './liveDatabase'

type Row = Record<string, unknown>
type Db = { query: (sql: string, values?: unknown[]) => Promise<{ rows: Row[]; rowCount?: number | null }> }
type Box = { name?: string; relationTo?: unknown; flattenedFields?: Box[]; blocks?: { slug: string; flattenedFields: Box[] }[] }
type Library = 'media' | 'documents'

/** What is taken out of a copy altogether. A preview needs none of it, and each of these can hold a name, a number or a key. */
const EMPTIED = ['enquiries', 'order-events', 'complaints', 'orders', 'audit-log', 'users', 'second-steps', 'problems', 'leftovers', 'payload-jobs', 'payload-kv', 'payload-preferences', 'payload-locked-documents']
/** What people have to agree to. Only what visitors see on this day is left of it. */
const TOLD = ['bridal-stories', 'case-studies']
const THINNED = [...TOLD, 'testimonials', 'documents', 'media']
/** What is about the house and its pieces, and stays. A new kind of entry has to be put on one of the three lists: a test asks for it. */
const KEPT = ['pieces', 'collections', 'journal', 'boutiques', 'pages', 'policies', 'faqs', 'authors', 'people', 'timeline', 'techniques', 'redirects', 'payload-migrations']
export const JUDGED = [...EMPTIED, ...THINNED, ...KEPT]

const table = (slug: string) => slug.replaceAll('-', '_')
const counted = (n: number, one: string, many = `${one}s`) => (n ? [`${n} ${n === 1 ? one : many}`] : [])

/** The boxes of a section that name something of a library, as ways through a column in which the sections of a page lie together. */
const waysTo = (library: Library, fields: Box[], at?: string): string[] => fields.flatMap((f) => [
  ...(at && f.relationTo === library ? [`${at}."${f.name}"[*]`] : []),
  ...waysTo(library, f.flattenedFields ?? [], at && `${at}."${f.name}"[*]`),
  ...(f.blocks ?? []).flatMap((b) => waysTo(library, b.flattenedFields, `$.** ? (@.blockType == "${b.slug}")`)),
])

/**
 * What the entries of the database still show of a library. A box with a column of its own is known to the database. What
 * stands in the middle of a text, or in sections that lie together in one column, is found by the way that leads to it.
 */
async function shownNow(db: Db, library: Library, config: SanitizedConfig): Promise<unknown[]> {
  const fields = await db.query(`SELECT conrelid::regclass::text AS place, quote_ident(attname) AS field FROM pg_constraint JOIN pg_attribute ON attrelid = conrelid AND attnum = conkey[1]
    WHERE contype = 'f' AND confrelid = $1::regclass AND conrelid <> confrelid AND attname NOT IN ('parent_id', '_parent_id')`, [library])
  const texts = await db.query(`SELECT quote_ident(table_name) AS place, quote_ident(column_name) AS field FROM information_schema.columns WHERE table_schema = 'public' AND data_type = 'jsonb'`)
  const ways = new Set([`$.** ? (@.relationTo == "${library}").value`, ...[...config.collections, ...config.globals].flatMap((c) => waysTo(library, c.flattenedFields as Box[]))])
  const found = await db.query([
    ...fields.rows.map((f) => `SELECT ${f.field} AS id FROM ${f.place}`),
    ...texts.rows.map((f) => `SELECT substring(coalesce(v ->> 'id', v #>> '{}') FROM '^\\d+$')::int FROM ${f.place}, unnest($1::text[]) AS way, jsonb_path_query(${f.field}, way::jsonpath, '{}', true) AS v`),
  ].join(' UNION '), [[...ways]])
  return found.rows.map((r) => r.id).filter(Boolean)
}

/**
 * Takes every person out of a copy of the live database and leaves what is needed to look at the site. Says what it took
 * out, or why it did nothing. All of it happens in one step or none of it. It writes into the tables itself: the
 * functions of the admin would take the files out of the store as well, and that may still be the store of the live site.
 */
export async function cleanCopy(db: Db, config: SanitizedConfig): Promise<{ refused: string } | { taken: string[] }> {
  const { owner } = await whose(db)
  if (owner === 'live') return { refused: 'This is the live database, or a copy that cannot be told from it. A copy is made with pg_dump. docs/runbook.md says how, under Backups.' }
  if (!owner) return { refused: 'This is not a copy of the live database, or it has been cleaned already.' }
  const there = new Set((await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`)).rows.map((r) => r.table_name))
  const take = async (from: string, which = 'true', values?: unknown[]) => (there.has(from) ? ((await db.query(`DELETE FROM ${from} WHERE ${which}`, values)).rowCount ?? 0) : 0)
  const n: Record<string, number> = {}
  await db.query('BEGIN')
  try {
    for (const slug of EMPTIED) n[slug] = await take(table(slug))
    // The house has deleted what lies in the trash. The database only keeps it for a while.
    n.trash = 0
    for (const { slug, trash, versions } of config.collections) if (trash) {
      const now = table(slug), gone = 'deleted_at IS NOT NULL'
      if (versions) await take(`_${now}_v`, `parent_id IN (SELECT id FROM ${now} WHERE ${gone})`)
      n.trash += await take(now, gone)
    }
    for (const slug of TOLD) {
      const now = table(slug), before = `_${now}_v`
      n[slug] = await take(now, `_status IS DISTINCT FROM 'published'`)
      // The admin lists an entry by its newest version, so the one that visitors see is kept and becomes the newest.
      await take(before, `id NOT IN (SELECT DISTINCT ON (parent_id) id FROM ${before} WHERE parent_id IS NOT NULL AND version__status = 'published' ORDER BY parent_id, updated_at DESC, id DESC)`)
      await db.query(`UPDATE ${before} SET latest = true, version_consent_notes = NULL, version_consent_signed_on = NULL`)
      await db.query(`UPDATE ${now} SET consent_notes = NULL, consent_signed_on = NULL`)
    }
    n.testimonials = await take('testimonials', `kind IS DISTINCT FROM 'press' AND consent_confirmed IS NOT TRUE`)
    n.documents = await take('documents', `kind IS DISTINCT FROM 'Certificate' OR NOT id = ANY($1)`, [await shownNow(db, 'documents', config)])
    // The still of a film, and the original of a picture that was extended, belong to it.
    const shown = await shownNow(db, 'media', config), beneath = await db.query(`SELECT poster_id, source_original_id FROM media WHERE id = ANY($1)`, [shown])
    n.media = await take('media', 'withheld IS TRUE OR NOT id = ANY($1)', [[...shown, ...beneath.rows.flatMap((r) => [r.poster_id, r.source_original_id]).filter(Boolean)]])
    // Of what is left, everything that is for the house's own records.
    await db.query(`UPDATE media SET title = NULL, location = NULL, people_shown = NULL, album = NULL, usage_rights = NULL, approved_by = CASE WHEN approved_by IS NOT NULL THEN 'The owner' END`)
    await take('media_texts')
    await db.query('UPDATE documents SET title = NULL')
    // Addresses only the house knows. A preview has no mail server (docs/runbook.md). If somebody gives it one, nobody here is written to.
    await db.query('UPDATE boutiques SET enquiry_email = NULL')
    await db.query('UPDATE _boutiques_v SET version_enquiry_email = NULL')
    await db.query('UPDATE gold_rate SET warn_to = NULL')
    await db.query('UPDATE verification SET mail_to = NULL')
    // Who gets the mails about orders: a box for several addresses has a table of its own.
    for (const boxes of ['selling_texts', '_selling_v_texts']) await take(boxes)
    // The names of those who made the yearly check are for the house. And in a trial nobody may be asked to pay into its real account.
    for (const [boxes, v] of [['selling', ''], ['_selling_v', 'version_']]) await db.query(`UPDATE ${boxes} SET ${v}bank_details = NULL, ${v}mail_proven_for = NULL, ${v}mail_proven_at = NULL,
      ${v}checked_by = CASE WHEN ${v}checked_by IS NOT NULL THEN 'Somebody of the house' END, ${v}signed_by = CASE WHEN ${v}signed_by IS NOT NULL THEN 'The owner' END`)
    await db.query(`COMMENT ON TABLE payload_migrations IS NULL`)
    await db.query('COMMIT')
  } catch (e) {
    await db.query('ROLLBACK')
    throw e
  }
  return { taken: [
    ...counted(n.enquiries, 'request'), ...counted(n.orders, 'order'), ...counted(n.complaints, 'complaint'), ...counted(n.trash, 'entry that lay in the trash', 'entries that lay in the trash'),
    ...counted(n['bridal-stories'] + n['case-studies'], 'story or commission that is not published', 'stories and commissions that are not published'),
    ...counted(n.testimonials, 'testimonial without consent', 'testimonials without consent'), ...counted(n.documents, 'paper'), ...counted(n.media, 'photograph or film that nothing shows now', 'photographs and films that nothing shows now'),
    ...counted(n.users, 'account'), ...counted(n['audit-log'], 'line in the record of changes', 'lines in the record of changes'),
  ] }
}
