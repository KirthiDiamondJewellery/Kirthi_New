import type { DefaultServerCellComponentProps, DocumentViewServerProps, UIFieldServerProps } from 'payload'

/** On the page of a piece, first in the side column: whether it is free, held or sold, as a link to the tab “Sold or held”. Not built yet (builder D). */
export const PieceNow = (_: UIFieldServerProps) => null
/** The same in the list of pieces. Not built yet (builder D). */
export const PieceNowCell = (_: DefaultServerCellComponentProps) => null
/** The tab “Sold or held” with its buttons. Not built yet (builder D). */
export function PieceNowTab(_: DocumentViewServerProps) {
  return <div className="gutter--left gutter--right"><p>This page is being built. No piece can be sold or held here yet.</p></div>
}
export default PieceNow
