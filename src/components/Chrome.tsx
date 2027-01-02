import Image from 'next/image'
import Link from 'next/link'
import { Coming } from '@/components/Coming'
import { EnquiryForm } from '@/components/EnquiryForm'
import { asMedia, Media } from '@/components/Media'
import { Sign } from '@/components/Sign'
import { boutiques, linked, navigation, seller, sellerPages, settings, shop } from '@/lib/cms'
import { chats, tel } from '@/lib/contact'
import { madePages } from '@/lib/selling'
import { ON_THE_WAY } from '@/lib/standardWords'
import { addressLine, tie } from '@/lib/text'
import { certificate } from '@/lib/whoSells'

/** What the button that leads to the house is called, everywhere. */
const STANDARD_ACTION = 'Request a consultation'

/** The logo beside the name of the house: the one chosen in the site settings, or the one the site was built with. */
const Logo = ({ chosen, first }: { chosen: unknown; first?: boolean }) =>
  asMedia(chosen)?.url ? <Sign media={chosen} alt="" className="mark sign" high={44} most={180} narrow="30vw" /> : <Image className="mark" src="/logo.png" alt="" width={507} height={640} priority={first} sizes="52px" />

/**
 * Everything that frames a page: header, menu, the action dock, the enquiry sheet, the image viewer and the footer.
 * Where parts stand in boxes of their own, a space stands between them all the same. It changes nothing to be seen, and
 * whoever reads the page without its styles (a search engine, an assistant, a reading view) does not run them together.
 */
export async function Header() {
  const s = await settings()
  return (
    <>
      <div className="thread" aria-hidden="true" />
      <header className="bar top">
        <Link className="wordmark" href="/"><Logo chosen={s.logo} first />{s.name}</Link>
        <Dock place="bar-actions" />
        <a className="menu-btn" href="#menu" data-open="menu" role="button" aria-haspopup="dialog">Menu<i aria-hidden="true" /></a>
      </header>
    </>
  )
}

export async function Menu() {
  const [s, nav, shops] = await Promise.all([settings(), navigation(), boutiques()])
  const menu = await Promise.all((await linked(nav.menu)).map(async (m) => ({ ...m, children: await linked(m.children) })))
  // A menu whose entries have links or pictures of their own is laid out for them. Without any it stays as it is.
  const deep = menu.some((m) => m.children.length), pictured = menu.some((m) => asMedia(m.featuredMedia)?.url)
  const action = nav.primaryActionLabel || STANDARD_ACTION
  return (
    <>
      {/* “Menu” leads to its address, and “Close” away from it. So both also work before the script has come, and without one (styles.css). */}
      <dialog className="menu" id="menu" aria-label="Menu">
        <div className={`panel${deep ? ' deep' : ''}${pictured ? ' pictured' : ''}`}>
          <div className="menu-top">
            <Link className="wordmark" href="/"><Logo chosen={s.logo} />{s.name}</Link>{' '}
            <a className="menu-close" href="#content" data-close role="button" aria-label="Close menu"><span aria-hidden="true">Close</span></a>
          </div>
          <nav aria-label="Main">
            <Link className="menu-home" href="/">{nav.homeLabel || 'Home'}</Link>
            <ol className="menu-list stagger">
              {menu.map((m, i) => (
                <li key={m.link} style={{ ['--i' as string]: i }}><Link href={m.link}><span className="t">{m.label}</span>{' '}{m.description ? <span className="d">{m.description}</span> : null}</Link>
                  {m.children.length ? <>{' '}<ul className="under">{m.children.flatMap((c) => [<li key={c.id ?? c.link}><Link href={c.link}>{c.label}</Link></li>, ' '])}</ul></> : null}
                  {/* Only a wide screen has room for it, and there it is seen while somebody is on this entry (styles.css). The entry says where it leads, so a screen reader is not told of the picture. */}
                  {asMedia(m.featuredMedia)?.url ? <span className="menu-pic" aria-hidden="true"><Media media={m.featuredMedia} ratio="4 / 5" sizes="30vw" plain /></span> : null}
                </li>
              ))}
            </ol>
          </nav>
          <div className="menu-foot stagger">
            <div style={{ ['--i' as string]: menu.length + 1 }} className="menu-actions">
              <a className="btn primary" href="/contact" data-close data-open="enquire" data-context="Consultation request">{action}</a>{' '}
              {shops.flatMap((b) => [<a key={b.id} className="btn" href={tel(b.phone)}>Call {b.locality}</a>, ' '])}
            </div>
          </div>
          <span className="menu-edge" />
        </div>
      </dialog>
    </>
  )
}

/** The button that leads to the house stands at the foot of a phone and in the header of a wide screen. It is written in both places, and each screen shows one (styles.css). */
export async function Dock({ place = 'dock' }: { place?: 'dock' | 'bar-actions' }) {
  const nav = await navigation(), sells = place === 'dock' && (await shop()).state !== 'closed'
  const action = nav.primaryActionLabel || STANDARD_ACTION
  return (
    <nav className={place} aria-label="Actions">
      {/* The bar is the same on every page, so without JavaScript the contact page sees from where somebody comes which piece is meant. */}
      <a className="btn" href="/contact?piece=here" rel="nofollow" data-only="piece" data-open="enquire" data-context="piece">Enquire</a>{' '}
      <a className="btn primary" href="/contact" data-open="enquire" data-context="Consultation request"><span className="long">{action}</span>{' '}<span className="short">{action === STANDARD_ACTION ? 'Consultation' : action}</span></a>
      {/* On the page of a piece that can be bought now, this takes the place of the consultation (styles.css). It leads to the button in the page, and what applies is read on the way. */}
      {sells ? <>{' '}<a className="btn primary" href="#buy" data-only="buy">Buy this piece</a></> : null}
    </nav>
  )
}

export async function Sheet() {
  const [s, nav, shops] = await Promise.all([settings(), navigation(), boutiques()])
  const chat = chats(shops, s.whatsapp)
  return (<>
    <dialog className="sheet" id="enquire" aria-labelledby="enquire-title">
      <div className="panel">
        <button className="sheet-grip" data-close aria-label="Close"><span>Close</span></button>
        <div className="sheet-body">
          <p className="sheet-kicker" data-context-out />
          <h2 id="enquire-title">{nav.primaryActionLabel || STANDARD_ACTION}</h2>
          <EnquiryForm page="/" context="Consultation request" inSheet />
          {(chat.length > 0 || shops.length > 0) && (
            <div className="sheet-alt">
              {/* Opened for a piece, the chat begins with its name and its page (Behaviours.tsx). */}
              {chat.flatMap((c) => [<a key={c.key} className="btn" data-chat href={c.href}>{c.label}</a>, ' '])}
              {shops.flatMap((b) => [<a key={b.id} className="btn" href={tel(b.phone)}>Call {b.locality}</a>, ' '])}
            </div>
          )}
        </div>
      </div>
    </dialog>
    <div className="beneath" aria-hidden="true" />
  </>)
}

export function Viewer() {
  return (
    <dialog className="viewer" id="viewer" aria-label="Image viewer">
      <div className="panel">
        <div className="viewer-top"><span className="viewer-zoom">100%</span>{' '}<span className="viewer-count" />{' '}<button data-close aria-label="Close viewer">Close</button></div>
        <div className="viewer-stage"><div className="viewer-img" /></div>
        <div className="viewer-bottom">
          <button data-turn="-1">Previous</button>
          <p><span aria-live="polite"><span className="viewer-caption" /> <span className="viewer-credit" /></span> <span className="viewer-hint"><span className="by-finger">Pinch or double-tap to zoom. Drag to move.</span>{' '}<span className="by-mouse">Scroll or double-click to zoom. Drag to move.</span></span></p>
          <button data-turn="1">Next</button>
        </div>
      </div>
    </dialog>
  )
}

/** What is said while a page is on its way, in the words of the house where it has written some. */
export async function OnTheWay() {
  const own = (await navigation()).onTheWay, say = (box: keyof typeof ON_THE_WAY) => own?.[box]?.trim() || ON_THE_WAY[box]
  return <Coming soon={say('soon')} late={say('late')} open={say('open')} />
}

export async function BackHome() {
  const nav = await navigation()
  return (
    <Link className="back-home" href="/">
      <span><b>{nav.backHomeLabel || 'Back to the home page'}</b>{' '}<span>Choose another part of the house.</span></span>
    </Link>
  )
}

/** The pages that say who sells and what applies, as far as there are any. Whatever the house has put into the foot itself is not named again. */
async function aboutTheSeller(there: string[]) {
  const [site, pages] = await Promise.all([seller(), sellerPages()]), made = madePages(site.house, site.s), who = made.includes('/who-you-buy-from')
  const all = [who && { name: 'Who you buy from', path: '/who-you-buy-from' }, made.includes('/complaints') && { name: 'Complaints', path: '/complaints' }, ...pages, who && certificate(site) && { name: 'Yearly check', path: '/who-you-buy-from#check' }]
  return all.flatMap((p) => (p && !there.includes(p.path) ? [p] : []))
}

export async function Footer() {
  const [s, nav, shops] = await Promise.all([settings(), navigation(), boutiques()])
  const footer = await linked(nav.footer), seller = await aboutTheSeller(footer.map((m) => m.link))
  return (
    <footer className="wrap foot">
      {shops.length > 0 && (
        <div className="foot-places">
          {shops.map((b) => (
            <address key={b.id}>
              <strong>{b.name}</strong>{' '}
              <span>{tie(addressLine(b))}</span>{' '}
              <a href={tel(b.phone)}>{tie(b.phone)}</a>
            </address>
          ))}
        </div>
      )}
      {footer.length + seller.length > 0 && (
        <nav aria-label="Footer">
          {footer.length > 0 && <ul className="foot-links">{footer.map((m) => <li key={m.link}><Link href={m.link}>{m.label}</Link></li>)}</ul>}
          {seller.length > 0 && <ul className="foot-links">{seller.map((p) => <li key={p.path}><Link href={p.path}>{p.name}</Link></li>)}</ul>}
        </nav>
      )}
      {asMedia(s.logo)?.url ? <Sign media={s.logo} alt={s.name} className="sign" high={120} most={320} narrow="80vw" late /> : <Image src="/logo.png" alt={s.name} width={507} height={640} loading="lazy" sizes="120px" />}
      <p className="mono">{s.name}</p>
    </footer>
  )
}
