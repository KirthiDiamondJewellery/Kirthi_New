import { andList } from './text'

/** The photographs of a piece taken all round it, from which a visitor can turn it. Fewer than these jump, and more would only make the page heavy. */
export const SIDES = { min: 8, max: 72 } as const
type Size = { width?: number | null; height?: number | null }

/** Why these photographs do not make a view from all sides, in a sentence for staff. */
export function sidesProblem(all: Size[]): string | null {
  const n = all.length
  if (!n) return null
  if (n < SIDES.min) return `The view from all sides needs at least ${SIDES.min} photographs, and ${n} ${n === 1 ? 'is' : 'are'} there. Add the others, or take these out.`
  if (n > SIDES.max) return `The view from all sides takes ${SIDES.max} photographs at most, and ${n} are there. Take out every second one, so that it still turns evenly.`
  const odd = all.flatMap((m, i) => (m.width === all[0].width && m.height === all[0].height ? [] : [`row ${i + 1}`]))
  return odd.length ? `The photographs of the view from all sides have to be of one size. ${andList(odd).replace(/^r/, 'R')} ${odd.length === 1 ? 'differs' : 'differ'} from the first.` : null
}
