import type { Field, Payload } from 'payload'
import { blocks } from '@/blocks'
import type { Id } from './eachBox'
import { LOOKED_IN } from './lookedIn'
import { BETWEEN, type Finder } from './lookFor'

/** What the database knows of an entry that was found. `now` and `then` say what of it was found, in the entry as it is stored and in versions of it, `version` is the newest of these, `times` their number, and `last` whether the last version is one of them. */
export type Hit = { now: number; then: number; version?: Id; times: number; last: boolean }
type Table = { name: string; columns: Record<string, { name: string; type: string }>; foreignKeys?: Record<string, { columns: string[]; foreignColumns: { table: string }[] }> }
/** One table with words of an entry: the SQL for the number of the entry, and for all the words of a row. */
type Source = { table: string; entry: string; words: string }

/** Between two boxes. So wide that no telephone number is put together out of both. */
const GAP = ' ····· '
/** Boxes of every list that hold nobody's words. */
export const NOBODYS = ['id', '_uuid', 'savedFrom', 'prepared']

/**
 * Words that stand in the sections of a page or in a formatted text without anybody having written them: what kind of
 * section, choice, list, line or letter it is, and the number of each section. “Norma” is no “normal”, and “Grid” no choice.
 */
const EDITOR = 'root paragraph text heading link autolink list listitem quote upload relationship block inlineBlock linebreak horizontalrule tab normal token segmented ltr rtl left center right justify start end h1 h2 h3 h4 h5 h6 ul ol bullet number check custom internal'.split(' ')
const choices = (fields: Field[]): string[] => fields.flatMap((f) => ('options' in f ? f.options.map((o) => (typeof o === 'string' ? o : o.value)) : 'fields' in f ? choices(f.fields) : []))
export const TECHNICAL = new RegExp(`^(?:[0-9a-f]{24}|${[...new Set([...EDITOR, ...Object.keys(LOOKED_IN), ...blocks.flatMap((b) => [b.slug, ...choices(b.fields)])])].join('|')})$`)

/** The tables of one list: its own, and beneath it one for each box that holds several lines. `up` leads from the number of a row in this table to the entry. */
function sources(all: Table[], { name, columns }: Table, skip: string[], json: (column: string) => string, entry = 'r."id"', up = (id: string) => id): Source[] {
  const skipped = (box: string) => [...NOBODYS, ...skip].some((s) => box === s || box.startsWith(`${s}_`))
  const words = Object.entries(columns).filter(([box, { type }]) => (name.endsWith('_texts') ? box === 'text' : /^(varchar|text|jsonb)$/.test(type) && !skipped(box.replace(/^version_/, ''))))
  const beneath = all.flatMap((t) => {
    const key = t.name.endsWith('_rels') ? undefined : Object.values(t.foreignKeys ?? {}).find((k) => /^(_parentID|parent)$/.test(k.columns[0]) && k.foreignColumns[0].table === name)
    const parent = key && t.columns[key.columns[0]].name
    return parent ? sources(all, t, skip, json, up(`r."${parent}"`), (id) => up(`(SELECT p."${parent}" FROM "${t.name}" p WHERE p."id" = ${id})`)) : []
  })
  return [...(words.length ? [{ table: name, entry, words: words.map(([, c]) => (c.type === 'jsonb' ? json(`r."${c.name}"`) : `r."${c.name}"`)).join(', ') }] : []), ...beneath]
}

/** So many versions are read with one question, so that none comes near the five seconds after which the site gives up. */
const STEP = 1000

/**
 * Asks the database which entries hold what was typed. It reads every word of every list, so it asks one question after
 * the other over a single connection, none of them long, and leaves the others to the visitors. Nothing is locked by it.
 */
export async function lookInto(payload: Payload, f: Finder): Promise<Map<string, Map<Id, Hit>>> {
  const all = Object.values(payload.db.rawTables) as Table[], table = (name: string) => all.find((t) => t.name === name)
  // In the raw text of a section a line break is written as two letters, and the second would stand before the next word.
  const raw = f.first.replaceAll(BETWEEN, `(?:\\\\[bfnrt]|${BETWEEN})`).replace(/\(\?<!\[[^\]]*\]\)/g, (edge) => `(?:${edge}|\\\\[bfnrt])`).replace(/\{0,3\}/g, '{0,6}')
  const path = `strict $.** ? (@.type() == "string" && @ like_regex ${JSON.stringify(f.first)} flag "s" && !(@ like_regex ${JSON.stringify(TECHNICAL.source)}))`
  const inJson = f.patterns.length + 2, given = [f.first, ...f.patterns, raw, path]
  // The way through each value of a section is long, so it is taken only where the raw text holds something.
  const json = (column: string) => `CASE WHEN ${column}::text ~ $${inJson} THEN (SELECT string_agg(v #>> '{}', '${GAP}') FROM jsonb_path_query(${column}, $${inJson + 1}::jsonpath) v) END`
  const ask = async (question: string) => (await payload.db.pool.query(question, question.includes('::jsonpath') ? given : given.slice(0, -2))).rows
  const bits = f.patterns.map((_, i) => `CASE WHEN words ~ $${i + 2} THEN ${2 ** i} ELSE 0 END`).join(' + ')
  /** The entries of these tables that hold enough of it, wherever in the entry it stands. */
  const holding = (from: Source[], among = (_entry: string) => '') => {
    const each = from.map((s) => `SELECT entry, ${bits} AS bits FROM (SELECT ${s.entry} AS entry, concat_ws('${GAP}', ${s.words}) AS words FROM "${s.table}" r ${among(s.entry)} OFFSET 0) w WHERE words ~ $1`)
    return `SELECT entry, bit_or(bits) AS bits FROM (${each.join(' UNION ALL ')}) held GROUP BY entry HAVING (bit_or(bits) & ${f.alone}) <> 0${f.name ? ` OR (bit_or(bits) & ${f.name}) = ${f.name}` : ''}`
  }

  const found = new Map<string, Map<Id, Hit>>()
  const hit = (list: string, id: Id): Hit => {
    const of = found.get(list) ?? found.set(list, new Map()).get(list)!
    return of.get(id) ?? of.set(id, { now: 0, then: 0, times: 0, last: false }).get(id)!
  }
  const lists = Object.entries(LOOKED_IN).map(([list, { skip = [] }]) => {
    const name = list.replaceAll('-', '_'), versions = table(`_${name}_v`)
    return { list, now: sources(all, table(name)!, skip, json), versions, then: versions ? sources(all, versions, skip, json) : [] }
  })
  for (const r of await ask(lists.map(({ list, now }) => `SELECT '${list}' AS list, entry, bits FROM (${holding(now)}) h`).join(' UNION ALL '))) hit(r.list, r.entry).now = r.bits

  const versioned = lists.filter((l) => l.versions)
  const begins = versioned.map(({ list, versions }) => `SELECT '${list}' AS list, "id" FROM (SELECT "id", row_number() OVER (ORDER BY "id") AS n FROM "${versions!.name}") v WHERE n % ${STEP} = 1`)
  const steps = (await payload.db.pool.query(`${begins.join(' UNION ALL ')} ORDER BY 1, 2`)).rows as { list: string; id: number }[]
  for (const [i, { list, id }] of steps.entries()) {
    const { versions, then } = versioned.find((l) => l.list === list)!, next = steps[i + 1]?.list === list ? steps[i + 1].id : null
    // A setting has no number of its own, and its last version is simply the newest.
    const [entry, last] = versions!.columns.parent ? ['v."parent_id"', 'v."latest"'] : [`'${list}'`, `v."id" = (SELECT max("id") FROM "${versions!.name}")`]
    const step = holding(then, (own) => `WHERE ${own} >= ${Number(id)}${next === null ? '' : ` AND ${own} < ${Number(next)}`}`)
    for (const r of await ask(`SELECT ${entry} AS entry, max(v."id") AS version, count(*)::int AS times, bool_or(${last}) AS last, bit_or(h.bits) AS bits FROM (${step}) h JOIN "${versions!.name}" v ON v."id" = h.entry GROUP BY 1`)) {
      const h = hit(list, r.entry)
      Object.assign(h, { version: r.version, times: h.times + r.times, last: h.last || r.last === true, then: h.then | r.bits })
    }
  }
  return found
}
