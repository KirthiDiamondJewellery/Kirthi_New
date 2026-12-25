export type Shape = { width?: number | null; height?: number | null } | null | undefined
export type PhotoRow<T> = { wide: boolean; items: { item: T; ratio: number }[] }

/** From six by five a picture counts as wide. Square ones, and nearly square ones, sit in pairs with the upright ones. */
const WIDE = 1.2

/**
 * Lays photographs out the way someone would by hand: a wide one across the page, two upright ones that follow
 * each other side by side, and an upright one with no neighbour on its own. The order the house gave is kept,
 * so moving a photograph in the admin is how the page is arranged.
 */
export function photoRows<T>(items: T[], shapeOf: (item: T) => Shape): PhotoRow<T>[] {
  const rows: PhotoRow<T>[] = []
  for (const item of items) {
    const shape = shapeOf(item)
    const ratio = shape?.width && shape.height ? shape.width / shape.height : 1
    const wide = ratio >= WIDE
    const last = rows.at(-1)
    if (!wide && last && !last.wide && last.items.length === 1) last.items.push({ item, ratio })
    else rows.push({ wide, items: [{ item, ratio }] })
  }
  return rows
}
