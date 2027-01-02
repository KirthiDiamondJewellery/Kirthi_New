import { boutiques, cms, facts, seller } from '@/lib/cms'
import { AMONG_ROBOTS, CHECK_PHONE, signTime } from '@/lib/enquiry'
import { pagesOf } from '@/lib/selling'
import { tie } from '@/lib/text'
import { keeper } from '@/lib/whoSells'

/** Said when a form comes back without JavaScript: what is wrong with a field, at the field, and what stands in the way of the whole request, above it. The address of the page names it, and holds nothing that was typed. */
const FIELD: Record<string, string> = { name: 'Please give your name.', phone: CHECK_PHONE, message: 'Please keep the message to 4,000 characters.' }
const WHOLE: Record<string, string> = { many: 'Too many requests have come from this connection.', robots: AMONG_ROBOTS, down: 'Your request could not be stored just now.' }

/**
 * The request form, in the enquiry sheet and on the contact page. It posts to the server and works with JavaScript switched
 * off. With it, the request goes out without leaving the page, so nothing typed is lost (Behaviours.tsx), and the thanks
 * take the place of the form. On the contact page it carries its own signed time stamp. The sheet sits on pages built ahead
 * of time, so there the stamp is fetched when it opens.
 */
export async function EnquiryForm({ page, context, piece, boutique, sent = false, errors = [], inSheet }: { page: string; context: string; piece?: { id: number; name: string } | null; boutique?: string; sent?: boolean; errors?: string[]; inSheet?: boolean }) {
  const [shops, f, site] = await Promise.all([boutiques(), facts(), seller()]), privacy = (await pagesOf(await cms(), site.s)).find((p) => p.field === 'privacyPage')
  const call = shops.length ? `Please call ${shops.map((b) => `${b.locality} ${b.phone}`).join(' or ')}.` : 'Please call the boutique.'
  /** When they will hear from the house, as far as the house has said it, and that they can call. */
  const afterwards = [f.answerTime?.trim(), shops.length ? 'If it cannot wait, call us.' : null].filter(Boolean).join(' ')
  // They stand in the address, which anybody can write: only the words known here say something.
  const known = errors.filter((e) => Object.hasOwn(FIELD, e) || Object.hasOwn(WHOLE, e))
  const whole = known.map((e) => WHOLE[e]).find(Boolean)
  const bad = (field: string) => known.includes(field) || undefined
  /** The sentence about a field stands in its label, so that it is read out with the field. */
  const wrong = (field: string) => <small className="wrong">{bad(field) ? FIELD[field] : null}</small>
  const Heading = inSheet ? 'h3' : 'h2'
  return (
    <div className="ask" id={inSheet ? undefined : 'enquire-form'}>
      <form className={inSheet ? undefined : 'form'} method="post" action="/enquire" hidden={sent}>
        {known.length > 0 && <p className="errors" role="alert" data-marked={whole ? undefined : ''}>{whole ? `${whole} ${call}` : 'Please check what is marked below.'}</p>}
        {piece ? <p className="meta">{context}</p> : null}
        <label><span>Name</span><input name="name" autoComplete="name" required maxLength={120} aria-invalid={bad('name')} />{wrong('name')}</label>{' '}
        <label><span>Phone or WhatsApp</span><input name="phone" type="tel" inputMode="tel" autoComplete="tel" required aria-invalid={bad('phone')} />{wrong('phone')}</label>{' '}
        {shops.length > 0 && (
          <label><span>Boutique</span>
            <select name="boutique" defaultValue={boutique ?? ''}>
              <option value="">Either</option>
              {shops.map((b) => <option key={b.id} value={b.slug}>{b.name}</option>)}
            </select>
          </label>
        )}{' '}
        <label><span>What would you like to discuss (optional)</span><textarea name="message" rows={inSheet ? 3 : 4} aria-invalid={bad('message')} />{wrong('message')}</label>
        {/* Left empty by people; filled by scripts. */}
        <div className="hp" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <input type="hidden" name="t" defaultValue={inSheet ? '' : signTime(process.env.PAYLOAD_SECRET || 'dev')} />
        <input type="hidden" name="page" defaultValue={page} />
        <input type="hidden" name="context" defaultValue={context} />
        <input type="hidden" name="piece" defaultValue={piece?.id ?? ''} />
        <button className="btn primary" type="submit">Send request</button>
        {site.s.enquiryMonths ? <p className="note">{tie(`We use your name, number and message only to answer you. ${keeper(site)} keeps them for ${site.s.enquiryMonths} months.`)}{privacy ? <> How we handle your data, and how to have it deleted: <a href={privacy.path}>Privacy</a>.</> : null}</p> : null}
        {/* What concerns the whole request, and for a screen reader that it is on its way. */}
        <p className="wrong" data-errors role="alert" />
        <p className="vh" role="status" />
      </form>
      <div className={inSheet ? 'sent' : 'sent empty'} role="status" tabIndex={-1} hidden={!sent}>
        <Heading>Your request has reached us.</Heading>
        {afterwards ? <p className="sub">{afterwards}</p> : null}
        {inSheet ? <button className="btn" data-close>Close</button> : null}
      </div>
    </div>
  )
}
