import type { DocumentViewServerProps, UIFieldServerProps } from 'payload'

/** On the page “Selling online”: open, closed or in trial, and what is missing. Not built yet (builder D). */
export const SellingPanel = (_: UIFieldServerProps) => null
/** The tab “Check”: the test mail, the timer, the comparison with Razorpay. Not built yet (builder D). */
export function SellingCheck(_: DocumentViewServerProps) {
  return <div className="gutter--left gutter--right"><p>This page is being built. Nothing can be checked here yet.</p></div>
}
export default SellingPanel
