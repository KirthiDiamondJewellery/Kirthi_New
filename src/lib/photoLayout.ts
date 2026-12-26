export type Shape = { width?: number | null; height?: number | null } | null | undefined
/** One row of pictures. "wide" means it goes across the whole page, not only the column of the text. */
export type PhotoRow<T> = { wide: boolean; items: T[] }

/** Width divided by height. A picture whose size is not known counts as square. */
export const ratioOf = (s: Shape) => (s?.width && s.height ? s.width / s.height : 1)
/** From six by five a picture is a wide one. Square ones, and nearly square ones, stand with the upright ones. */
export const isWide = (s: Shape) => ratioOf(s) >= 1.2
/**
 * Whether the pictures of a story told while scrolling can lie exactly over each other: the first step has one, there are at least
 * two, none is a film, and none is cut by more than a thirtieth. A step may go without a picture: the one before it stays.
 */
export function oneShape(pictures: (Shape | 'film')[]) {
  const all = pictures.filter((p) => p != null), first = all[0]
  if (pictures[0] == null || all.length < 2 || !first || first === 'film') return false
  return all.every((p) => p !== 'film' && Boolean(p?.width && p.height) && Math.abs(ratioOf(p) / ratioOf(first) - 1) <= 1 / 30)
}
/** Less wide than this, a picture going across the page would be much taller than most screens. */
const ACROSS = 1.4

/**
 * Lays photographs out the way someone would by hand. The order the house gave is kept, so moving a photograph in the
 * admin is how the page is arranged. Upright ones stand in pairs, and after two pairs one stands alone. A wide one goes
 * across the page; where three or more follow each other, one across and two side by side take turns.
 */
export function photoRows<T>(items: T[], shapeOf: (item: T) => Shape): PhotoRow<T>[] {
  const rows: PhotoRow<T>[] = []
  for (let from = 0; from < items.length; ) {
    // The pictures of one kind that follow each other.
    const wide = isWide(shapeOf(items[from]!))
    const next = items.findIndex((item, i) => i > from && isWide(shapeOf(item)) !== wide)
    const run = items.slice(from, next < 0 ? undefined : next)
    from += run.length
    const turns = run.length > 2, startsWithTwo = run.length % 3 === 2
    for (let n = 0; run.length; n++) {
      const two = wide ? turns && (n % 2 === 0) === startsWithTwo : n % 3 < 2 || run.length < 3
      const row = run.splice(0, two ? 2 : 1)
      rows.push({ wide: wide && (row.length > 1 || ratioOf(shapeOf(row[0]!)) >= ACROSS), items: row })
    }
  }
  return rows
}
