import type { PriceCopy, Way } from '@/lib/orders/contract'
import { money } from '@/lib/orders/words'
import { tie } from '@/lib/text'

/** The parts of a price, line by line (13.2). `ways` says how the piece reaches the buyer. Where nothing is said of buying, there are none, and nothing is said of delivery either. */
export const PriceParts = ({ price: { lines, gst, gstPercent, total }, ways }: { price: Pick<PriceCopy, 'lines' | 'gst' | 'gstPercent' | 'total'>; ways: Way[] }) => (
  <table className="breakdown">
    <caption className="vh">How this price is made up</caption>
    <tbody>
      {[...lines, ...(gst ? [{ label: `GST at ${gstPercent}%`, paise: gst }] : [])].map((l) => <tr key={l.label}><th scope="row">{tie(l.label)}</th><td>{money(l.paise)}</td></tr>)}
      {ways.includes('courier') ? <tr><th scope="row">Insured delivery</th><td>included</td></tr> : ways.length ? <tr><td colSpan={2}>Collected at a boutique</td></tr> : null}
      <tr className="sum"><th scope="row">Total</th><td>{money(total)}</td></tr>
    </tbody>
  </table>
)
