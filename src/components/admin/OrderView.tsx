import type { DefaultServerCellComponentProps, DocumentViewServerProps } from 'payload'

/** The screen of one order, in place of Payload's form. Not built yet (builder D). */
export function OrderView(_: DocumentViewServerProps) {
  return <div className="gutter--left gutter--right"><p>This page is being built. Nothing can be done with an order here yet.</p></div>
}
/** The column “What is needed” in the list of orders: the first line of `needs()`. Not built yet (builder D). */
export const OrderNeedsCell = (_: DefaultServerCellComponentProps) => null
export default OrderView
