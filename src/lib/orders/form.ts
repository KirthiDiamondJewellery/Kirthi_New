import { fullNumber, moreThanOne, plain, readable } from '../contact'
import { indiaDate } from '../india'
import { pinFits, stateName } from '../states'
import { oneLine } from '../text'
import type { Boutique, Order, Way } from './contract'

type Typed = Record<string, string>
type Wrong = { errors: Record<string, string> }
/** What somebody has typed, box by box. A tick is "on" or missing. */
export const readForm = (form: FormData): Typed => Object.fromEntries([...form].flatMap(([name, value]) => (typeof value === 'string' ? [[name, value]] : [])))

const long = (s: string, max: number) => [...s].length > max
/** Several lines, as an address has them, without what the database does not take. */
export const lines = (s?: string) => (s ?? '').split(/\r\n?|[\n\u2028\u2029]/).map(oneLine).join('\n').replace(/\n{3,}/g, '\n\n').trim()
/** There has to be something to see, and not only a letter without shape or width. */
export const empty = (s: string) => !s.replace(/\p{DI}/gu, '').trim()
/** Without blanks, dashes and the marks that nobody sees, and with figures as 0 to 9 whatever the keyboard wrote: a telephone number in Malayalam figures is taken as well. */
export const bare = (s?: string) => plain(s).replace(/[\s\p{Pd}]/gu, '')
const mailOf = (typed: Typed) => oneLine(typed.email?.replace(/\p{Cf}/gu, ''))

const MAIL = /^[^\s@,;:<>()[\]"\\]+@(?:[^\s@.,;:<>()[\]"\\]+\.)+[^\s@.,;:<>()[\]"\\]{2,}$/
/** The address that somebody has typed, if it is a whole one. */
export const mailIn = (typed: Typed) => { const email = mailOf(typed); return MAIL.test(email) && !long(email, 160) ? email : null }
/** Slips that are often made in an address: letters of a well known name changed or left out, or an ending that no address has. */
const SLIP = /@(?:gmail\.(?!com$)|(?:gmial|gamil|gmali|gmai|gmal|gmil|gnail|gmaill|ggmail|hmail|yaho|yahooo|yhoo|yaoo|hotmial|hotmal|hotmai|hotnail|outlok|outook|redifmail|rediffmial|iclod|icoud)\.)|\.(?:con|cmo|ocm|comm|vom|xom|cpm)$/i
/** What is asked once: an address that looks like a slip, a State that does not fit the PIN code. What comes a second time is taken, because our lists can be wrong and nobody may be stuck here. */
export const sureOf = (typed: Typed) => `${mailOf(typed)}|${bare(typed.pin)}/${typed.state ?? ''}`

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/
/** A PAN and a day of birth in clear. They go into the table sealed, and nowhere else. */
export type Secret = { pan: string; born: string }
/** The boxes about the PAN, on the form and later on the page of the order. `limit` is the amount above which the law asks for it, in words. */
export function checkPan(typed: Typed, { limit, now }: { limit: string; now: Date }): Wrong | { data: Pick<Order, 'panTail' | 'panName'>; secret: Secret } {
  const errors: Record<string, string> = {}, pan = bare(typed.pan).toUpperCase(), card = typed.panOther === 'on' ? oneLine(typed.panName) : ''
  if (!pan) errors.pan = `Please give us your PAN. The law asks for it when an order comes to more than ${limit}.`
  else if (!PAN.test(pan)) errors.pan = 'A PAN has five letters, four digits and one letter. Please check it.'
  else if (pan[3] !== 'P') errors.pan = 'This is not the PAN of a person. Online we sell to private buyers only. Please write to us.'
  if (typed.panOther === 'on' && empty(card)) errors.panName = 'Please write the name as it stands on the card.'
  else if (long(card, 200)) errors.panName = 'Please shorten the name to 200 characters.'
  const [d, m, y] = ['bornDay', 'bornMonth', 'bornYear'].map((box) => bare(typed[box])), born = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  const real = /^\d{4}-\d{2}-\d{2}$/.test(born) && new Date(`${born}T00:00:00Z`).toJSON()?.startsWith(born), today = indiaDate(now), adult = `${Number(today.slice(0, 4)) - 18}${today.slice(4)}`
  if (!d && !m && !y) errors.bornDay = 'Please give us your date of birth.'
  else if (!real || born < '1900' || born > today) errors.bornDay = 'Please check the date.'
  else if (born > adult) errors.bornDay = 'Buyers here are 18 or older. Please ask a boutique.'
  return Object.keys(errors).length ? { errors } : { data: { panTail: pan.slice(-4), panName: card || null }, secret: { pan, born } }
}

type Asked = { madeToOrder: boolean; needsPan: boolean; ways: Way[]; boutiques: Boutique[]; now: Date; limit?: string }
/**
 * The rules of 13.5. Everything that is wrong is said at once, in the order of the page. What does not belong to the way
 * somebody has chosen is left out: a browser without the newer CSS shows him every part of the form.
 */
export function checkForm(typed: Typed, { madeToOrder, needsPan, ways, boutiques, now, limit = '₹2,00,000' }: Asked): Wrong | { data: Partial<Order>; secret?: Secret } {
  const errors: Record<string, string> = {}
  /** One box: what it says, or what is wrong with it. `without` is the sentence for an empty one, where something is needed. */
  const box = (name: string, max: number, without?: string, { several, too = `Please shorten this to ${max.toLocaleString('en-IN')} characters.` }: { several?: boolean; too?: string } = {}): string | null => {
    const says = several ? lines(typed[name]) : oneLine(typed[name])
    if (empty(says)) { if (without) errors[name] = without; return null }
    if (long(says, max)) errors[name] = too
    return says
  }
  const person = (name: string, without?: string) => box(name, 200, without, { too: 'Please shorten the name to 200 characters.' })
  const sure = (typed.sure ?? '').split('|'), again = sureOf(typed).split('|')

  const buyerName = person('name', 'Please tell us your name.'), email = mailOf(typed), phone = oneLine(typed.phone), phoneClean = fullNumber(phone)
  if (!email) errors.email = 'Please give us your e-mail address.'
  else if (!mailIn(typed)) errors.email = 'This e-mail address does not look complete. Please check it.'
  else if (SLIP.test(email) && sure[0] !== again[0]) errors.email = `Is ${email} right? If it is, press Continue again.`
  if (!bare(phone)) errors.phone = 'Please give us your phone number.'
  else if (!phoneClean) errors.phone = moreThanOne(phone) ? 'Please give one phone number only, without an extension.' : 'This phone number does not look complete. Please check it.'
  const reach = box('reach', 120)

  const delivery = ways.find((w) => w === typed.delivery), sent = delivery === 'courier', other = sent && typed.who === 'other', collected = delivery === 'collect'
  if (!delivery) errors.delivery = 'Please choose how you want to receive the piece.'
  const at = collected ? boutiques.find((b) => `${b.id}` === typed.boutique) : undefined
  if (collected && !at) errors.boutique = 'Please choose the boutique where you collect it.'
  const otherCollects = collected ? person('otherCollects') : null
  const recipientName = other ? person('recipientName', 'Please tell us who will receive the piece.') : null, mobile = other ? /^91([6-9]\d{9})$/.exec(fullNumber(oneLine(typed.recipientPhone)) ?? '') : null
  if (other && !mobile) errors.recipientPhone = 'Please give us an Indian mobile number of the person who receives it, ten digits.'
  const ownAddress = other || collected ? box('ownAddress', 300, 'Please give us your own address. It goes on the bill.', { several: true }) : null

  const addressLine = sent ? box('addressLine', 200, 'Please tell us the house or flat, and the street.') : null, locality = sent ? box('locality', 120, 'Please tell us the area or locality.') : null
  const landmark = sent ? box('landmark', 120) : null, pin = sent ? bare(typed.pin) : null
  if (sent && !/^[1-9]\d{5}$/.test(pin!)) errors.pin = pin ? 'A PIN code in India has six digits. Please check it.' : 'Please give us the PIN code.'
  const town = sent ? box('town', 80, 'Please tell us the town or city.') : null, stateCode = stateName(typed.state) ? typed.state : null
  if (!stateCode) errors.state = 'Please choose the State.'
  else if (sent && !errors.pin && !pinFits(pin!, stateCode) && sure[1] !== again[1]) errors.state = 'The PIN code and the State do not fit together. Please check both. If they are right, press Continue again.'

  const wishes = madeToOrder ? box('wishes', 2000, 'Please tell us the size, or write that you are not sure.', { several: true }) : sent ? box('wishes', 2000, undefined, { several: true }) : null
  const pan = needsPan ? checkPan(typed, { limit, now }) : null
  if (pan && 'errors' in pan) Object.assign(errors, pan.errors)
  if (typed.agree !== 'on') errors.agree = 'Please read the terms and tick the box if you agree.'
  if (madeToOrder && typed.agreeMade !== 'on') errors.agreeMade = 'Please read this and tick the box if you agree.'

  if (Object.keys(errors).length) return { errors }
  return {
    data: {
      buyerName, buyerEmail: email, buyerPhone: phone, phoneClean, reach, delivery, collectAt: at?.id ?? null, otherCollects, recipientName, recipientPhone: mobile ? readable(`+91${mobile[1]}`) : null, ownAddress,
      addressLine, locality, landmark, pin, town, stateCode: stateCode as Order['stateCode'], wishes, ...(pan && 'data' in pan ? pan.data : {}),
    },
    ...(pan && 'secret' in pan ? { secret: pan.secret } : {}),
  }
}
