import type { DefaultServerCellComponentProps, DocumentViewServerProps, UIFieldServerProps } from 'payload'
import type { Role } from '@/access'
import { canClaim, holderOf } from '@/lib/orders/rules'
import { isSaid, said } from '@/lib/orders/said'
import { modeNow } from '@/lib/selling'

/** On the page of a piece, first in the side column: whether it is free, held or sold, as a link to the tab “Sold or held”. Not built yet (builder D). */
export const PieceNow = (_: UIFieldServerProps) => null
/** The same in the list of pieces. Payload draws it in the form too, where there is no `rowData`. Not built yet (builder D). */
export const PieceNowCell = (_: Partial<DefaultServerCellComponentProps>) => null
/** The tab “Sold or held” with its buttons. Only the one that Payload's own button sends people to is here so far; the others are not built yet (builder D). */
export async function PieceNowTab({ doc, hasPublishedDoc, payload, searchParams, user }: DocumentViewServerProps) {
  const id = Number(doc.id), holder = await holderOf(payload, id, modeNow()), code = searchParams?.said
  const role = (user as { role?: Role } | undefined)?.role
  const free = role && canClaim(holder, 'hide', { kind: 'staff', id: Number(user!.id), name: '', role }, new Date()) === true
  return (
    <div className="gutter--left gutter--right">
      {isSaid(code, 'staff') ? <p role="status"><strong>{said(code, 'staff', holder)}</strong></p> : null}
      <p>This page is being built. No piece can be sold or held here yet.</p>
      {free && hasPublishedDoc ? <form method="post" action={`/api/pieces/${id}/now`}><button className="btn btn--style-primary btn--size-medium" style={{ minHeight: 48 }} name="do" value="hide">Take it off the site</button></form> : null}
    </div>
  )
}
export default PieceNow
