/** The order in which the sides are fetched: first a few all round, then those between them, so that it can soon be turned. */
export function inTurn(n: number): number[] {
  const out = new Set<number>()
  for (let step = 2 ** Math.ceil(Math.log2(n)); step >= 1; step /= 2) for (let i = 0; i < n; i += step) out.add(i)
  return [...out]
}
/** Once over the width of the picture turns it once round. */
export const viewAfter = ({ from, moved, across, of }: { from: number; moved: number; across: number; of: number }) => (((from - (across ? Math.round((moved / across) * of) : 0)) % of) + of) % of
/** The side nearest to the one that is asked for, of those that have come. Behind the last lies the first. */
export function nearest(view: number, there: boolean[]): number | null {
  for (let away = 0; away <= there.length / 2; away++) for (const i of [view + away, view - away]) { const at = (i + there.length) % there.length; if (there[at]) return at }
  return null
}
