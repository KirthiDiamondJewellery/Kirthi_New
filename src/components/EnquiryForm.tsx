import { boutiques, facts } from '@/lib/cms'
import { AMONG_ROBOTS, CHECK_PHONE, signTime } from '@/lib/enquiry'

const MESSAGES: Record<string, string> = { name: 'Please give your name.', phone: CHECK_PHONE, email: 'Please check the email address.', message: 'Please keep the message shorter.', many: 'Too many requests have come from this connection.', robots: AMONG_ROBOTS, down: 'Your request could not be stored just now.' }

/** What somebody reads after sending: when they will hear from the house, as far as the house has said it, and that they can call. */
export async function Afterwards() {
  const [f, shops] = await Promise.all([facts(), boutiques()])
  const says = [f.answerTime?.trim(), shops.length ? 'If it cannot wait, call us.' : null].filter(Boolean).join(' ')
  return says ? <p className="sub">{says}</p> : null
}

/**
 * The consultation request form. It posts to the server and works with JavaScript switched off.
 * On the contact page it carries its own signed time stamp. Inside the enquiry sheet, which sits on pages
 * built ahead of time, the stamp is fetched when the sheet opens.
 */
export async function EnquiryForm({ page, context, piece, sent, errors = [], inSheet }: { page: string; context: string; piece?: { id: number; name: string } | null; sent?: boolean; errors?: string[]; inSheet?: boolean }) {
  const shops = await boutiques()
  const call = shops.length ? `Please call ${shops.map((b) => `${b.locality} ${b.phone}`).join(' or ')}.` : 'Please call the boutique.'
  if (sent)
    return (
      <div className="empty" id="enquire-form" role="status">
        <h2>Your request has reached us.</h2>
        <Afterwards />
      </div>
    )
  return (
    <form className={inSheet ? undefined : 'form'} id={inSheet ? undefined : 'enquire-form'} method="post" action="/enquire">
      {errors.length > 0 && (
        <div className="errors" role="alert">
          <p>Please check the following.</p>
          <ul>{errors.map((e) => <li key={e}>{MESSAGES[e] ?? 'Please check the form.'}{['many', 'robots', 'down'].includes(e) ? ` ${call}` : null}</li>)}</ul>
        </div>
      )}
      {piece ? <p className="meta">{context}</p> : null}
      <label><span>Name</span><input name="name" autoComplete="name" required maxLength={120} aria-invalid={errors.includes('name') || undefined} /></label>
      <label><span>Phone or WhatsApp</span><input name="phone" type="tel" inputMode="tel" autoComplete="tel" required pattern="[0-9+ \(\)\-.]{8,}" aria-invalid={errors.includes('phone') || undefined} /></label>
      {shops.length > 0 && (
        <label><span>Boutique</span>
          <select name="boutique" defaultValue="">
            <option value="">Either</option>
            {shops.map((b) => <option key={b.id} value={b.slug}>{b.name}</option>)}
          </select>
        </label>
      )}
      <label><span>What would you like to discuss (optional)</span><textarea name="message" rows={inSheet ? 3 : 4} maxLength={4000} /></label>
      {/* Left empty by people; filled by scripts. */}
      <div className="hp" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <input type="hidden" name="t" defaultValue={inSheet ? '' : signTime(process.env.PAYLOAD_SECRET || 'dev')} />
      <input type="hidden" name="page" defaultValue={page} />
      <input type="hidden" name="context" defaultValue={context} />
      <input type="hidden" name="piece" defaultValue={piece?.id ?? ''} />
      <button className="btn primary" type="submit">Send request</button>
    </form>
  )
}
