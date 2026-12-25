import { tie } from '@/lib/text'

type Words = { title?: string | null; text?: string | null; button?: string | null }

/** The way to the house at the end of a page. Its words stand in the admin, under Navigation; the button is always there. On the page of a boutique the request is for that boutique. */
export function Invitation({ words, context, label, boutique }: { words?: Words | null; context: string; label?: string | null; boutique?: string }) {
  return (
    <section className="wrap">
      <div className="empty cta">
        {words?.title ? <h2>{tie(words.title)}</h2> : null}
        {words?.text ? <p className="sub">{tie(words.text)}</p> : null}
        <p className="actions"><a className="btn primary" href={boutique ? `/contact?boutique=${boutique}` : '/contact'} data-open="enquire" data-context={context}>{words?.button || label || 'Request a consultation'}</a></p>
      </div>
    </section>
  )
}
