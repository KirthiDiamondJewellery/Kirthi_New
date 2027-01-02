import { AskUs } from '@/components/shop/AskUs'

/** What somebody reads whose order is not found (end of 13.7): a wrong address, an order that was deleted, or `/order/unknown`. */
export default function NoSuchOrder() {
  return (
    <article className="buying" data-ground="stone">
      <div className="page-head">
        <div className="wrap">
          <h1>We cannot find this order.</h1>
          <p className="sub">Please use the link in the last e-mail we sent you, or call us. If the e-mail address of the order was changed, the new link went to the new address. If you have just paid, please do not pay a second time: the payment reaches us even when this page does not open.</p>
        </div>
      </div>
      <AskUs />
    </article>
  )
}
