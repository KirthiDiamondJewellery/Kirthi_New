import Image from 'next/image'
import Link from 'next/link'
import { EnquiryForm } from '@/components/EnquiryForm'
import { boutiques, isLive, navigation, settings } from '@/lib/cms'

const tel = (n: string) => `tel:${n.replace(/[^\d+]/g, '')}`
const live = async <T extends { link: string }>(items: T[] | null | undefined) => (await Promise.all((items ?? []).map(async (m) => ((await isLive(m.link)) ? m : null)))).filter((m): m is Awaited<T> => m !== null)

/** Everything that frames a page: header, menu, the action dock, the enquiry sheet, the image viewer and the footer. */
export async function Header() {
  const s = await settings()
  return (
    <>
      <div className="thread" aria-hidden="true" />
      <header className="bar top">
        <Link className="wordmark" href="/"><Image className="mark" src="/logo.png" alt="" width={507} height={640} priority sizes="52px" />{s.name}</Link>
        <a className="menu-btn" href="#site-menu" data-open="menu" role="button" aria-haspopup="dialog">Menu<i aria-hidden="true" /></a>
      </header>
    </>
  )
}

export async function Menu() {
  const [s, nav, shops] = await Promise.all([settings(), navigation(), boutiques()])
  const menu = await live(nav.menu)
  const action = nav.primaryActionLabel || 'Request a consultation'
  return (
    <>
      <dialog className="menu" id="menu" aria-label="Menu">
        <div className="panel">
          <div className="menu-top">
            <Link className="wordmark" href="/"><Image className="mark" src="/logo.png" alt="" width={507} height={640} sizes="52px" />{s.name}</Link>
            <button className="menu-close" data-close aria-label="Close menu"><span aria-hidden="true">Close</span></button>
          </div>
          <nav aria-label="Main">
            <Link className="menu-home" href="/">{nav.homeLabel || 'Home'}</Link>
            <ol className="menu-list stagger">
              {menu.map((m, i) => (
                <li key={m.link} style={{ ['--i' as string]: i }}><Link href={m.link}><span className="n">{String(i + 1).padStart(2, '0')}</span><span className="t">{m.label}</span>{m.description ? <span className="d">{m.description}</span> : null}</Link></li>
              ))}
            </ol>
          </nav>
          <div className="menu-foot stagger">
            <div style={{ ['--i' as string]: menu.length + 1 }} className="menu-actions">
              <a className="btn primary" href="/contact" data-close data-open="enquire" data-context="Consultation request">{action}</a>
              {shops.map((b) => <a key={b.id} className="btn" href={tel(b.phone)}>Call {b.locality}</a>)}
            </div>
          </div>
        </div>
      </dialog>
      {/* Without JavaScript the Menu link lands here: the same links, in the page. */}
      <noscript>
        <nav id="site-menu" className="wrap" aria-label="Main, without JavaScript">
          <ul className="foot-links">{[{ link: '/', label: nav.homeLabel || 'Home' }, ...menu, { link: '/contact', label: action }].map((m) => <li key={m.link}><a href={m.link}>{m.label}</a></li>)}</ul>
        </nav>
      </noscript>
    </>
  )
}

export async function Dock() {
  const nav = await navigation()
  const action = nav.primaryActionLabel || 'Request a consultation'
  return (
    <nav className="bar dock" aria-label="Actions">
      <a className="btn" href="/contact" data-only="piece" data-open="enquire" data-context="piece">Enquire</a>
      <a className="btn primary" href="/contact" data-open="enquire" data-context="Consultation request"><span className="long">{action}</span><span className="short">Consultation</span></a>
    </nav>
  )
}

export async function Sheet() {
  const [s, shops] = await Promise.all([settings(), boutiques()])
  const wa = (n?: string | null) => n?.replace(/[^\d]/g, '') || null
  const own = shops.filter((b) => wa(b.whatsapp))
  const whatsapp = own.length ? null : wa(s.whatsapp)
  return (
    <dialog className="sheet" id="enquire" aria-labelledby="enquire-title">
      <div className="panel">
        <button className="sheet-grip" data-close aria-label="Close. Drag down or press to dismiss" />
        <div className="sheet-body">
          <p className="sheet-kicker" data-context-out />
          <h2 id="enquire-title">Request a consultation</h2>
          <EnquiryForm page="/" context="Consultation request" inSheet />
          <p className="sheet-note" data-errors role="alert" />
          <div className="sent" role="status">
            <h3>Your request has reached us.</h3>
            <p>The boutique will reply during opening hours.</p>
            <button className="btn" data-close>Close</button>
          </div>
          {(whatsapp || own.length > 0 || shops.length > 0) && (
            <div className="sheet-alt">
              {whatsapp ? <a className="btn" href={`https://wa.me/${whatsapp}`}>WhatsApp</a> : null}
              {own.map((b) => <a key={'w' + b.id} className="btn" href={`https://wa.me/${wa(b.whatsapp)}`}>WhatsApp {b.locality}</a>)}
              {shops.map((b) => <a key={b.id} className="btn" href={tel(b.phone)}>Call {b.locality}</a>)}
            </div>
          )}
        </div>
      </div>
    </dialog>
  )
}

export function Viewer() {
  return (
    <dialog className="viewer" id="viewer" aria-label="Image viewer">
      <div className="panel">
        <div className="viewer-top"><span className="viewer-zoom">100%</span><button data-close aria-label="Close viewer">Close</button></div>
        <div className="viewer-stage"><div className="viewer-img" /></div>
        <p className="viewer-bottom"><span className="viewer-caption" /><span className="viewer-hint">Pinch or double-tap to zoom. Drag to move.</span></p>
      </div>
    </dialog>
  )
}

export async function BackHome() {
  const nav = await navigation()
  return (
    <Link className="back-home" href="/">
      <span><b>{nav.backHomeLabel || 'Back to the necklace'}</b><span>Choose another part of the house.</span></span>
    </Link>
  )
}

export async function Footer() {
  const [s, nav, shops] = await Promise.all([settings(), navigation(), boutiques()])
  const footer = await live(nav.footer)
  return (
    <footer className="wrap foot">
      {shops.length > 0 && (
        <div className="foot-places">
          {shops.map((b) => (
            <address key={b.id}>
              <strong>{b.name}</strong>
              <span>{b.streetAddress}, {b.locality}{b.postalCode ? ` ${b.postalCode}` : ''}</span>
              <a href={tel(b.phone)}>{b.phone}</a>
            </address>
          ))}
        </div>
      )}
      {footer.length > 0 && <nav aria-label="Footer"><ul className="foot-links">{footer.map((m) => <li key={m.link}><Link href={m.link}>{m.label}</Link></li>)}</ul></nav>}
      <Image src="/logo.png" alt={s.name} width={507} height={640} loading="lazy" sizes="120px" />
      <p className="mono">{s.name}</p>
    </footer>
  )
}
