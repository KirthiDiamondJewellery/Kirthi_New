import type { ReactNode } from 'react'
import { Media } from '@/components/Media'
import type { PieceCopy } from '@/lib/orders/contract'
import { tie } from '@/lib/text'

/** The size of a ring as it is said to somebody who buys it: "Size 12, inner diameter 16.5 mm". */
export const ringSize = ({ size, ringInside }: Pick<PieceCopy, 'size' | 'ringInside'>) => [size && !/size/i.test(size) ? `Size ${size}` : size, ringInside && `inner diameter ${ringInside} mm`].filter(Boolean).join(', ')
/** What a piece is made of and what it weighs, on one line. */
const madeOf = (c: PieceCopy) => [c.metal, c.purity, c.grossWeight && `${c.grossWeight} g gross`, c.netWeight && `${c.netWeight} g net`, !c.grossWeight && !c.netWeight && c.goldWeight && `${c.goldWeight} g of gold`].filter(Boolean).join(', ')
/** Everything that was said of the piece: also its measures, its stones and its papers. */
export const allOf = (c: PieceCopy, huid?: string | null) => [madeOf(c), ringSize(c), c.dimensions, ...c.stones.map((s) => s.replace(/\b(colour|clarity|cut) /g, '$1\u00a0')), c.certificate && `Certificate: ${c.certificate}`, huid && `Hallmark: HUID ${huid}. You can check it in the BIS Care app.`].filter((x): x is string => Boolean(x))

/** A name with a very long word is set smaller, so that the word stays whole on a telephone. */
export const long = (name: string) => (/\S{15}/.test(name) ? 'long' : '')

/** The piece as the buyer sees it, on the form and in his order: its photograph, its name, and what it is, unless something else stands there. `named`: the heading of the page is its name already. */
export const ThePiece = ({ copy: c, named, children }: { copy: PieceCopy; named?: boolean; children?: ReactNode }) => (
  <div className="ordered">
    <Media media={c.image} ratio="4 / 5" sizes="112px" plain />
    <div>
      {named ? null : <p className={`name ${long(c.name)}`.trim()}>{tie(c.name, 'title')}</p>}
      {c.reference ? <p className="meta">Ref. {c.reference}</p> : null}
      {children ?? [madeOf(c), ringSize(c)].filter(Boolean).map((x) => <p key={x}>{tie(x)}</p>)}
    </div>
  </div>
)

/** The band at the head of every page of a trial. */
export const Trial = ({ mode }: { mode: 'test' | 'live' }) => (mode === 'test' ? <p className="trial">Test order. No money is moving.</p> : null)
