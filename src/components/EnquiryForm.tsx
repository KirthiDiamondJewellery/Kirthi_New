import { boutiques } from '@/lib/cms'
import { signTime } from '@/lib/enquiry'

const MESSAGES: Record<string, string> = { name: 'Please give your name.', phone: 'Please check the phone or WhatsApp number.', email: 'Please check the email address.', message: 'Please keep the message shorter.', form: 'Too many requests from this connection. Please call the boutique.' }

/** The consultation request form. It posts to the server and works with JavaScript switched off. */
export async function EnquiryForm({ page, context, sent, errors = [] }: { page: string; context: string; sent?: boolean; errors?: string[] }) {
  const shops = await boutiques()
  if (sent)
    return (
      <div className="empty" id="enquire" role="status">
        <h2>Your request has reached us.</h2>
        <p>The boutique will reply during opening hours.</p>
      </div>
    )
  return (
    <form className="form" id="enquire" method="post" action="/enquire">
      {errors.length > 0 && (
        <div className="errors" role="alert">
          <p>Please check the following.</p>
          <ul>{errors.map((e) => <li key={e}>{MESSAGES[e] ?? 'Please check the form.'}</li>)}</ul>
        </div>
      )}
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
      <label><span>What would you like to discuss (optional)</span><textarea name="message" rows={4} maxLength={4000} /></label>
      {/* Left empty by people; filled by scripts. */}
      <div className="hp" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <input type="hidden" name="t" value={signTime(process.env.PAYLOAD_SECRET || 'dev')} />
      <input type="hidden" name="page" value={page} />
      <input type="hidden" name="context" value={context} />
      <button className="btn primary" type="submit">Send request</button>
    </form>
  )
}
