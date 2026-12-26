'use client'
import { unstable_rethrow } from 'next/navigation'
import { useActionState, useEffect, useRef, type ReactNode } from 'react'
import type { FormState } from '@/lib/orders/contract'
import { money } from '@/lib/orders/words'
import { STATES } from '@/lib/states'
import { tie } from '@/lib/text'
import { PriceParts } from './PriceParts'

type Action = (before: FormState, form: FormData) => Promise<FormState>
/** What the page has to say beside the fields. It is made on the server, together with the price, and comes anew with every answer. */
type Said = {
  pan: string; terms: string; press: string | null
  notice: { seller: string; panDays: number; officer: string | null; privacy: string | null }
  /** The end of the PAN that an order already has. */
  stored: string | null
  /** The value is above what the courier insures. */
  tooDear: boolean
}
type Props = { action: Action; first: FormState; made: boolean; asksPan: boolean; boutiques: { id: number; name: string }[]; said: Said; head: ReactNode; piece: ReactNode; applies: ReactNode; refusal: ReactNode }

/** Somebody has pressed the button and the form did not arrive: the network, or a site that was renewed in the meantime. */
const NOT_SENT = 'We could not accept the form. Please try once more, or call us.'
const typed = (form: FormData) => Object.fromEntries([...form].filter((x): x is [string, string] => typeof x[1] === 'string'))
/** The date of birth has three boxes and one sentence. */
const boxOf = (name: string) => (name.startsWith('born') ? 'born' : name)

/**
 * The form of a piece (13.4, 13.5), and whatever above it changes with an answer. It imports nothing of src/lib/orders but
 * types and words.ts. It is an ordinary form and works without script. With it the answer comes without a new page, what
 * was typed stays also when the network fails, and the first thing a keyboard or a screen reader meets is what is wrong.
 */
export function BuyForm({ action, first, made, asksPan, boutiques, said, head, piece, applies, refusal }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const sent: Action = async (before, form) => {
    try { return await action(before, form) } catch (e) {
      // Next leads on to the order with an error of its own.
      unstable_rethrow(e)
      return { ...before, values: typed(form), errors: {}, form: NOT_SENT, n: before.n + 1 }
    }
  }
  // On the server the action itself has to stand here: from that Next writes a form that a browser without script can send.
  const [state, send, busy] = useActionState(typeof window === 'undefined' ? action : sent, first)
  const { values, errors, n } = state, seal = state.seal ?? first.seal ?? '', price = (state.quote ?? first.quote)?.price, ways = (state.quote ?? first.quote)?.ways ?? []
  const wrong = [...new Map(Object.entries(errors).map(([name, says]) => [boxOf(name), says]))]

  // Whoever comes back to this page after sending it finds the order he has made, and changes it (12.2). Next would show him the page as it was before.
  const mark = (sent?: true, address?: string) => history.replaceState({ ...history.state, sent }, '', address)
  useEffect(() => { if (history.state?.sent) { mark(); location.reload() } }, [])
  useEffect(() => {
    if (!n) return
    mark()
    box.current?.focus()
    const bare = document.title.replace(/^Error: /, '')
    document.title = wrong.length || state.form ? `Error: ${bare}` : bare
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for every answer
  }, [n])

  if (refusal && !n) return refusal
  const both = ways.includes('courier') && ways.includes('collect'), sends = ways.includes('courier')
  /** A part that is needed only after a certain choice. CSS shows it then (styles.css). A browser that cannot do that shows every part, and this line. */
  const only = (when: string, words: string) => (both ? { className: `if-${when}`, note: <p className="only">{words}</p> } : { className: undefined, note: null })
  const blame = Object.fromEntries(wrong)
  /** What belongs to a field: the hint, and what is wrong with it, both read out together with it. */
  const about = (name: string, hint?: unknown) => [hint ? `f-${name}-hint` : '', blame[name] ? `f-${name}-error` : ''].filter(Boolean).join(' ') || undefined
  const bad = (name: string) => (blame[name] ? true : undefined)
  const aid = (name: string, hint?: ReactNode, when = '') => <>{hint ? <span id={`f-${name}-hint`} className={`hint ${when}`.trim()}>{hint}</span> : null}{blame[name] ? <span id={`f-${name}-error`} className="wrong">{blame[name]}</span> : null}</>
  const field = (name: string, label: string, hint?: ReactNode, { lines, ...rest }: { lines?: number } & React.InputHTMLAttributes<HTMLInputElement> = {}) => {
    const box = { id: `f-${name}`, name, defaultValue: values[name] ?? '', 'aria-describedby': about(name, hint), 'aria-invalid': bad(name) }
    return <div className="field"><label htmlFor={`f-${name}`}>{label}</label>{aid(name, hint)}{lines ? <textarea {...box} rows={lines} autoComplete={rest.autoComplete} /> : <input {...box} {...rest} />}</div>
  }
  const choice = (name: string, legend: string, options: [value: string, label: string, note?: string][], begins?: string, main?: boolean) => (
    <fieldset className={main ? undefined : 'choice'} role="radiogroup" aria-describedby={about(name)} aria-invalid={bad(name)}>
      <legend>{legend}</legend>{aid(name)}
      {options.map(([value, label, note], i) => <label key={value} className="tick"><input type="radio" id={i ? undefined : `f-${name}`} name={name} value={value} defaultChecked={(values[name] ?? begins) === value} /><span>{tie(label)}{note ? <small>{note}</small> : null}</span></label>)}
    </fieldset>
  )
  const tick = (name: string, label: string) => (
    <div className="field">{aid(name)}<label className="tick"><input type="checkbox" id={`f-${name}`} name={name} defaultChecked={values[name] === 'on'} aria-describedby={about(name)} aria-invalid={bad(name)} /><span>{label}</span></label></div>
  )
  const collected = only('collect', 'Only if you collect it.'), brought = only('courier', 'Only if a courier brings it.'), other = only('other', 'Only if somebody else receives it.'), own = only('own', 'Only if somebody else receives it, or if you collect it.')
  const { notice } = said

  return (
    <>
      {head}
      <div className="wrap">
        <div id="now" ref={box} role="status" aria-atomic="true" tabIndex={-1} className={n ? 'errors' : undefined}>
          {wrong.length ? <><h2>Please look at {wrong.length > 1 ? `these ${wrong.length} fields` : 'this field'} again</h2><ul>{wrong.map(([name, says]) => <li key={name}><a href={`#f-${name}`} onClick={(e) => { const to = document.getElementById(`f-${name}`); if (!to) return; e.preventDefault(); to.scrollIntoView({ block: 'center' }); to.focus({ preventScroll: true }) }}>{says}</a></li>)}</ul></> : null}
          {state.form ? <p>{tie(state.form)}</p> : null}
        </div>
      </div>
      <section className="wrap">
        <h2 className="sec">The piece</h2>
        {piece}
        {price ? <div className="pricing"><p className="price">{money(price.total)} <span className="note">including GST</span></p><PriceParts price={price} ways={ways} /></div> : null}
        {applies}
      </section>
      <section className="wrap">
        <h2 className="sec">Your details</h2>
        <p>Every field is needed, unless it says optional.</p>
        <form className="order-form" action={send} noValidate onSubmit={(e) => {
          if (busy) return e.preventDefault()
          const token = seal.split('.')[1]
          mark(true, token && `?from=${token}`)
        }}>
          <input type="hidden" name="seal" value={seal} /><input type="hidden" name="sure" value={values.sure ?? ''} />
          <div className="hp" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>

          <fieldset>
            <legend>You</legend>
            {field('name', 'Your full name', asksPan ? 'As on your PAN card.' : null, { autoComplete: 'name' })}
            {field('email', 'E-mail', 'The link to your order and the receipt go there.', { type: 'email', autoComplete: 'email' })}
            {field('phone', 'Phone', sends ? 'We and the courier call this number about the delivery.' : 'We call this number about your piece.', { type: 'tel', autoComplete: 'tel' })}
            {field('reach', 'When can we reach you? (optional)', sends ? 'India time. We call or write before the piece leaves.' : 'India time.')}
          </fieldset>

          {both ? choice('delivery', 'How you receive it', [['courier', 'By insured courier, to an address in India'], ['collect', 'I collect it at a boutique']], undefined, true)
            : <fieldset><legend>How you receive it</legend><p>You collect this piece at a boutique.{said.tooDear ? ' At this value we do not send a piece by courier.' : ''}</p><input type="hidden" name="delivery" value="collect" /></fieldset>}
          <div className={collected.className}>
            {collected.note}
            {choice('boutique', 'Boutique', boutiques.map((b) => [`${b.id}`, b.name]))}
            {field('otherCollects', 'Somebody else may collect it: name (optional)', null, { autoComplete: 'section-to name' })}
          </div>
          {both ? (
            <div className="if-courier">
              {brought.note}
              {choice('who', 'Who receives it', [['self', 'I receive it myself'], ['other', 'Somebody else receives it', 'The bill goes into a closed envelope with your name on it.']], 'self')}
              <div className="if-other">
                {other.note}
                {field('recipientName', 'Name of the person who receives it', null, { autoComplete: 'section-to name' })}
                {field('recipientPhone', 'Mobile number in India of that person', 'Please tell them that you gave us their name and number.', { type: 'tel', autoComplete: 'section-to tel' })}
              </div>
            </div>
          ) : null}
          <div className={own.className}>{own.note}{field('ownAddress', 'Your own address, for the papers', 'Any country.', { lines: 3, autoComplete: 'street-address' })}</div>

          <fieldset className={both ? 'if-chosen' : 'goes-on'}>
            {both ? <legend className="if-courier">Where the courier brings it</legend> : null}
            {both ? (
              <div className="if-courier">
                {brought.note}
                {field('addressLine', 'House or flat, and street', null, { autoComplete: 'section-to shipping address-line1' })}
                {field('locality', 'Area or locality', null, { autoComplete: 'section-to shipping address-line2' })}
                {field('landmark', 'Landmark (optional)', null, { autoComplete: 'section-to shipping address-line3' })}
                {field('pin', 'PIN code', null, { inputMode: 'numeric', autoComplete: 'section-to shipping postal-code', className: 'narrow' })}
                {field('town', 'Town or city', null, { autoComplete: 'section-to shipping address-level2' })}
              </div>
            ) : null}
            <div className="field">
              <label htmlFor="f-state">State or union territory</label>
              {aid('state', 'The State where you live. It decides how the GST is split. If you live abroad and want to collect the piece yourself, please call us before you order.', collected.className)}
              <select key={n} id="f-state" name="state" defaultValue={values.state ?? ''} autoComplete={`${both ? 'section-to shipping ' : ''}address-level1`} aria-describedby={about('state', true)} aria-invalid={bad('state')}>
                <option value="">Please choose</option>
                {STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
              </select>
            </div>
            {both && !made ? <div className="if-courier">{field('wishes', 'Anything the courier should know? (optional)', null, { lines: 2 })}</div> : null}
          </fieldset>

          {made ? <div className="alone">{field('wishes', 'Size and wishes', 'Write the size if you know it, or that you are not sure. We call you before we begin.', { lines: 4 })}</div> : null}

          {asksPan ? (
            <fieldset>
              <legend>PAN</legend>
              <p>{tie(said.pan)}</p>
              {said.stored ? <p>PAN ending {said.stored} is stored. Leave these fields empty to keep it.</p> : null}
              {field('pan', 'PAN', null, { autoComplete: 'off', autoCapitalize: 'characters', spellCheck: false, className: 'narrow' })}
              {tick('panOther', 'My name on the card is written differently.')}
              <div className="if-card"><p className="only">Only if it is written differently.</p>{field('panName', 'Name as it stands on the card', null, { autoComplete: 'off' })}</div>
              <fieldset className="choice" aria-describedby={about('born', true)}>
                <legend>Date of birth</legend>
                {aid('born', <>We need it once, to check the PAN on the tax department&rsquo;s page, and delete it then.</>)}
                <div className="born">
                  {([['bornDay', 'Day', 'bday-day'], ['bornMonth', 'Month', 'bday-month'], ['bornYear', 'Year', 'bday-year']] as const).map(([name, label, fills], i) => (
                    <div key={name}><label htmlFor={i ? `f-${name}` : 'f-born'}>{label}</label><input id={i ? `f-${name}` : 'f-born'} name={name} inputMode="numeric" autoComplete={fills} defaultValue={values[name] ?? ''} aria-invalid={bad('born')} /></div>
                  ))}
                </div>
              </fieldset>
            </fieldset>
          ) : null}

          <fieldset>
            <legend>The terms</legend>
            <p className="terms">{tie(said.terms)}</p>
            {tick('agree', 'I have read these terms and agree to them.')}
            {made ? tick('agreeMade', 'This piece is made for me. I can cancel it until you write to me that work has begun. After that I cannot cancel or return it because I change my mind. If it is faulty, not what we agreed, or later than the promised date, I can.') : null}
          </fieldset>

          <p className="note">
            {notice.seller} needs your name, telephone, e-mail and address to make, bill and deliver your piece{asksPan ? ', your PAN and date of birth, which we type into the page of the Income Tax Department to check them' : ''}{sends ? ', and the name and number of the person who receives it' : ''}.{' '}
            {sends ? 'The courier gets the name, address and number for the delivery. ' : ''}Our accountant gets the bill, and Razorpay gets what you type on its own page. The companies that run our website and our e-mail keep the data for us.{' '}
            {sends ? `The bill${asksPan ? ', with your PAN,' : ''} travels in the parcel. ` : ''}Bills and orders must be kept for seven tax years{asksPan ? `; the PAN is deleted here ${notice.panDays} days after delivery and stays only on the bill` : ''}.
            {notice.officer ? ` You can ask to see, correct or delete your data: ${notice.officer}.` : ''}{notice.privacy ? <> <a href={notice.privacy}>Privacy</a></> : null}
          </p>
          {said.press ? <p>{tie(said.press)}</p> : null}
          <button className="btn primary" type="submit" aria-disabled={busy || undefined}>{busy ? 'One moment' : 'Continue'}</button>
          <p className="vh" role="status">{busy ? 'One moment' : ''}</p>
          <p className="note">Nothing is charged yet. You see everything once more before you pay.</p>
        </form>
      </section>
    </>
  )
}
