'use client'
import { useEffect, type ReactNode } from 'react'
import type { FormState } from '@/lib/orders/contract'
import { money } from '@/lib/orders/words'
import { STATES } from '@/lib/states'
import { tie } from '@/lib/text'
import { fields } from './fields'
import { PriceParts } from './PriceParts'
import { type Action, ForMachines, SendIt, useSending } from './sending'

/** The list of src/lib/states.ts goes by the numbers of the tax department, and nobody looks for his State by number. */
const BY_NAME = [...STATES].sort((a, b) => (a.name < b.name ? -1 : 1))

/** What the page has to say beside the fields. It is made on the server, together with the price, and comes anew with every answer. */
type Said = {
  pan: ReactNode; terms: string; press: string | null
  notice: { seller: string; panDays: number; officer: string | null; privacy: string | null }
  /** The end of the PAN that an order already has. */
  stored: string | null
  /** The value is above what the courier insures. */
  tooDear: boolean
}
type Props = { action: Action<FormState>; first: FormState; made: boolean; asksPan: boolean; boutiques: { id: number; name: string }[]; said: Said; head: ReactNode; piece: ReactNode; applies: ReactNode; refusal: ReactNode }

/**
 * The form of a piece (13.4, 13.5), and whatever above it changes with an answer. It imports nothing of src/lib/orders but
 * types and words.ts.
 */
export function BuyForm({ action, first, made, asksPan, boutiques, said, head, piece, applies, refusal }: Props) {
  const { state, send, submit, busy, wrong, now } = useSending(action, first)
  const { values, n } = state, seal = state.seal ?? first.seal ?? '', price = (state.quote ?? first.quote)?.price, ways = (state.quote ?? first.quote)?.ways ?? []
  // Whoever comes back to this page after sending it finds the order he has made, and changes it (12.2). Next would show him the page as it was before.
  const mark = (sent?: true, address?: string) => history.replaceState({ ...history.state, sent }, '', address)
  useEffect(() => { if (history.state?.sent) { mark(); location.reload() } }, [])
  useEffect(() => { if (n) mark() }, [n])

  if (refusal && !n) return refusal
  const both = ways.includes('courier') && ways.includes('collect'), sends = ways.includes('courier')
  /** A part that is needed only after a certain choice. CSS shows it then (styles.css). A browser that cannot do that shows every part, and this line. */
  const only = (when: string, words: string) => (both ? { className: `if-${when}`, note: <p className="only">{words}</p> } : { className: undefined, note: null })
  const { about, bad, aid, field, choice, tick, pan } = fields(values, wrong)
  const collected = only('collect', 'Only if you collect it.'), brought = only('courier', 'Only if a courier brings it.'), other = only('other', 'Only if somebody else receives it.'), own = only('own', 'Only if somebody else receives it, or if you collect it.')
  const { notice } = said
  // A browser that translates the page puts every text into elements of its own. React then changes only what is the one text of its element, so whatever an answer can change is written as one.
  const uses = [
    `${notice.seller} needs your name, telephone, e-mail and address to make, bill and deliver your piece${asksPan ? ', your PAN and date of birth, which we type into the page of the Income Tax Department to check them' : ''}${sends ? ', and the name and number of the person who receives it' : ''}.`,
    sends && 'The courier gets the name, address and number for the delivery.',
    'Our accountant gets the bill, and Razorpay gets what you type on its own page. The companies that run our website and our e-mail keep the data for us.',
    sends && `The bill${asksPan ? ', with your PAN,' : ''} travels in the parcel.`,
    `Bills and orders must be kept for seven tax years${asksPan ? `; the PAN is deleted here ${notice.panDays} days after delivery and stays only on the bill` : ''}.`,
    notice.officer && `You can ask to see, correct or delete your data: ${notice.officer}.`,
  ].filter(Boolean).join(' ')

  return (
    <>
      {head}
      <div className="wrap">{now()}</div>
      <section className="wrap">
        <h2 className="sec">The piece</h2>
        {piece}
        {price ? <div className="pricing"><p className="price"><span>{money(price.total)}</span> <span className="note">including GST</span></p><PriceParts price={price} ways={ways} /></div> : null}
        {applies}
      </section>
      <section className="wrap">
        <h2 className="sec">Your details</h2>
        <p>Every field is needed, unless it says optional.</p>
        <form className="order-form" action={send} noValidate onSubmit={(e) => {
          const token = seal.split('.')[1]
          if (!busy) mark(true, token && `?from=${token}`)
          submit(e)
        }}>
          <input type="hidden" name="seal" value={seal} /><input type="hidden" name="sure" value={values.sure ?? ''} />
          <ForMachines />

          <fieldset>
            <legend>You</legend>
            {field('name', 'Your full name', asksPan ? 'As on your PAN card.' : null, { autoComplete: 'name' })}
            {field('email', 'E-mail', 'The link to your order and the receipt go there.', { type: 'email', autoComplete: 'email' })}
            {field('phone', 'Phone', sends ? 'We and the courier call this number about the delivery.' : 'We call this number about your piece.', { type: 'tel', autoComplete: 'tel' })}
            {field('reach', 'When can we reach you? (optional)', sends ? 'India time. We call or write before the piece leaves.' : 'India time.')}
          </fieldset>

          {both ? choice('delivery', 'How you receive it', [['courier', 'By insured courier, to an address in India'], ['collect', 'I collect it at a boutique']], { main: true })
            : <fieldset><legend>How you receive it</legend><p>You collect this piece at a boutique.{said.tooDear ? ' At this value we do not send a piece by courier.' : ''}</p><input type="hidden" name="delivery" value="collect" /></fieldset>}
          <div className={collected.className}>
            {collected.note}
            {choice('boutique', 'Boutique', boutiques.map((b) => [`${b.id}`, b.name]))}
            {field('otherCollects', 'Somebody else may collect it: name (optional)', null, { autoComplete: 'section-to name' })}
          </div>
          {both ? (
            <div className="if-courier">
              {brought.note}
              {choice('who', 'Who receives it', [['self', 'I receive it myself'], ['other', 'Somebody else receives it', 'The bill goes into a closed envelope with your name on it.']], { begins: 'self' })}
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
              <select id="f-state" name="state" defaultValue={values.state ?? ''} autoComplete={`${both ? 'section-to shipping ' : ''}address-level1`} aria-describedby={about('state', true)} aria-invalid={bad('state')}>
                <option value="">Please choose</option>
                {BY_NAME.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
              </select>
            </div>
            {both && !made ? <div className="if-courier">{field('wishes', 'Anything the courier should know? (optional)', null, { lines: 2 })}</div> : null}
          </fieldset>

          {made ? <div className="alone">{field('wishes', 'Size and wishes', 'Write the size if you know it, or that you are not sure. We call you before we begin.', { lines: 4 })}</div> : null}

          {asksPan ? (
            <fieldset>
              <legend>PAN</legend>
              <p>{said.pan}</p>
              {said.stored ? <p>PAN ending {said.stored} is stored. Leave these fields empty to keep it.</p> : null}
              {pan()}
            </fieldset>
          ) : null}

          <fieldset>
            <legend>The terms</legend>
            <p className="terms">{tie(said.terms)}</p>
            {tick('agree', 'I have read these terms and agree to them.')}
            {made ? tick('agreeMade', 'This piece is made for me. I can cancel it until you write to me that work has begun. After that I cannot cancel or return it because I change my mind. If it is faulty, not what we agreed, or later than the promised date, I can.') : null}
          </fieldset>

          <p className="note"><span>{tie(uses)}</span>{notice.privacy ? <> <a href={notice.privacy}>Privacy</a></> : null}</p>
          {said.press ? <p>{tie(said.press)}</p> : null}
          <SendIt busy={busy}>Continue</SendIt>
          <p className="note">Nothing is charged yet. You see everything once more before you pay.</p>
        </form>
      </section>
    </>
  )
}
