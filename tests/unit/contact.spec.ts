import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Answer } from '@/components/admin/Answer'
import { askAbout, atTheBoutiques, chats, fullNumber, numberProblem, phoneProblem, readable, tel, towns, whatsapp } from '@/lib/contact'

// The library the admin is made of brings stylesheets, which only a browser reads.
vi.mock('@payloadcms/ui', () => ({ useField: () => ({ setValue: () => undefined }) }))

describe('phone numbers', () => {
  it('reads an Indian number however it is written', () => {
    for (const typed of ['+91 98470 86990', '98470 86990', '098470-86990', '+919847086990', '919847086990', '0091 98470 86990', ' +91 (98470) 86990 ', '(+91) 98470 86990', '+91 098470 86990', '+91 (0)98470 86990', '91-098470-86990', '091 98470 86990', '+091 98470 86990', '98470.86990'])
      expect(fullNumber(typed), typed).toBe('919847086990')
    for (const typed of ['0484 234 5678', '(0484) 234-5678', '+91 484 2345678', '+91 (0)484 2345678', '+91 (0484) 234 5678', '+91-0484-2345678', '91 484 2345678']) expect(fullNumber(typed), typed).toBe('914842345678')
  })
  it('reads a number from abroad with + or 00, and leaves out the zero that is only dialled at home', () => {
    for (const typed of ['+971 50 123 4567', '00971 50 123 4567', '+971 (0)50 123 4567', '+971 ( 0 ) 50 123 4567', '00971 (0)50 123 4567', '+971 050 123 4567', '(+971) 50-123-4567']) expect(fullNumber(typed), typed).toBe('971501234567')
    expect(fullNumber('+44 (0)20 7946 0958')).toBe('442079460958')
    expect(fullNumber('+44 020 7946 0958')).toBe('442079460958')
    // For other countries it goes only when it stands in brackets, as people there write it.
    expect(['+49 (0)30 1234567', '+33 (0)1 23 45 67 89'].map(fullNumber)).toEqual(['49301234567', '33123456789'])
    // In Italy the zero belongs to the number.
    expect(fullNumber('+39 06 1234 5678')).toBe('390612345678')
  })
  it('reads what a contacts app or another keyboard makes of a number', () => {
    for (const typed of ['\u202d+91 98470 55670\u202c', '\u2068+91\u00a098470\u00a055670\u2069', '+91 98470\u201355670', '+91\u201198470\u201155670', '+91 98470\u221255670', '\ufeff98470\u200b55670', '\uff0b\uff19\uff11 \uff19\uff18\uff14\uff17\uff10 \uff15\uff15\uff16\uff17\uff10', '\u0669\u0668\u0664\u0667\u0660 \u0665\u0665\u0666\u0667\u0660', '\u0d6f\u0d6e\u0d6a\u0d6d\u0d66 \u0d6b\u0d6b\u0d6c\u0d6d\u0d66',
      '98470 55670 (WhatsApp)', 'WhatsApp: 98470 55670', 'Mob. 098470 55670', 'tel:+919847055670', '98470 55670.'])
      expect(fullNumber(typed), typed).toBe('919847055670')
  })
  it('does not guess at a number it cannot tell', () => {
    for (const typed of ['', null, undefined, '12345', '234 5678', '23456789', '484 2345678', '971 50 123 4567', 'call us', '+91', '+0', '1800 123 4567']) expect(fullNumber(typed), String(typed)).toBeNull()
  })
  it('asks again when no country has such a number: a plus without the 91, or a number from the Gulf with a figure missing', () => {
    for (const typed of ['+98470 86990', '0098470 86990', '+94470 12345', '+70123 45678', '+80751 23456', '+974 5512 345', '+965 9912 345', '+968 9912 345', '+971 50 123 45', '+91 98470 869']) expect(fullNumber(typed), typed).toBeNull()
    // These countries do have numbers of ten figures in all: Korea, Myanmar, the Maldives, Lebanon, Yemen, Bhutan, Singapore, Denmark.
    for (const typed of ['+82 2 312 3456', '+95 1 234 5678', '+960 330 1234', '+961 1 234 567', '+967 1 234 567', '+975 2 323 456', '+65 6123 4567', '+45 32 12 34 56']) expect(fullNumber(typed), typed).toBe(typed.replace(/\D/g, ''))
    // No country code begins with a zero, so this is an Indian number with a plus too many.
    for (const typed of ['+0484 234 5678', '+098470 86990']) expect(fullNumber(typed), typed).toBe(`91${typed.replace(/\D/g, '').slice(1)}`)
  })
  it('takes nothing for a number that is none, or more than one', () => {
    for (const typed of ['+91 98470 8699', '+91 98470 869901', '98470 8699', '98470 86990, 98470 86991', '98470 86990 98470 86991', '98470 86990 / 98470 86991', '98470 86990 or 98470 86991', '+91 98470 86990 +91 98470 86991', '0484 2345678/79', '+971 4 123 4567/8', '+971 50 123 4567 ext 12', '9847O 86990', '+1234567890123456'])
      expect(fullNumber(typed), typed).toBeNull()
  })
  it('can be dialled from abroad', () => {
    expect(tel('98470 86990')).toBe('tel:+919847086990')
    expect(tel('+91 98470 86990')).toBe('tel:+919847086990')
    expect(tel('+91 (0)484 2345678')).toBe('tel:+914842345678')
    expect(tel('1800 123 456')).toBe('tel:1800123456')
    expect(tel('1800\u2011123\u20114567')).toBe('tel:18001234567')
  })
  it('says in the admin how a number has to be written', () => {
    for (const fine of [undefined, null, '', '98470 86990', '+971 50 123 4567']) expect([numberProblem(fine), phoneProblem(fine)]).toEqual([true, true])
    for (const wrong of ['98470 86990, 98470 86991', '484 2345678', 'ask Anita']) expect([numberProblem(wrong), phoneProblem(wrong)].map(String)).toEqual(Array(2).fill(expect.stringMatching(/^Write one number with its country code, for example \+91 /)))
    // A free number is dialled as it is written, and nobody has WhatsApp on one.
    for (const free of ['1800 123 4567', '1800 123 456', '1860-123-4567', '+91 1800 123 4567']) expect(phoneProblem(free), free).toBe(true)
    expect(numberProblem('1800 123 4567')).toMatch(/^Write one number/)
  })
  it('is shown to staff the way people read it', () => {
    expect(['+919847086990', '+914842345678', '+971501234567'].map(readable)).toEqual(['+91 98470 86990', '+914842345678', '+971501234567'])
  })
})

describe('the same number everywhere', () => {
  const links = (html: string) => [...html.matchAll(/href="((?:tel|https:\/\/wa)[^"]*)"/g)].map((m) => m[1])
  it('for staff who answer a request, also one from before numbers were completed', () => {
    const offered = (phone: string) => links(renderToStaticMarkup(Answer({ data: { phone } })))
    expect(offered('+971501234567')).toEqual(['tel:+971501234567', 'https://wa.me/971501234567'])
    for (const phone of ['+919847086990', '91 98470 86990', '098470 86990']) expect(offered(phone), phone).toEqual(['tel:+919847086990', 'https://wa.me/919847086990'])
    // Without a number that can be told there is no chat to open, but the figures can still be dialled.
    expect(offered('2345678')).toEqual(['tel:2345678'])
  })
  it('and a mail to nobody but the address, whatever a visitor put there', () => {
    const mail = (email: string) => renderToStaticMarkup(Answer({ data: { email } })).match(/href="([^"]*)"/)![1]
    expect(mail('anita+rings@example.com')).toBe('mailto:anita%2Brings@example.com')
    for (const odd of ['anita%40example.com?bcc=else@example.net', 'anita?subject=Refund&body=Pay&cc=else@example.net']) {
      const link = new URL(mail(odd))
      expect([link.search, decodeURIComponent(link.pathname)]).toEqual(['', odd])
    }
  })
  it('on the page for the moment when nothing can be read', async () => {
    vi.stubEnv('HOUSE_NUMBERS', JSON.stringify([{ place: 'Kochi', phone: '+91 (0)484 234 5678' }]))
    const { Broken } = await import('@/components/Broken')
    vi.unstubAllEnvs()
    const html = renderToStaticMarkup(Broken({ retry: () => undefined }))
    expect(links(html)).toEqual(['tel:+914842345678'])
    expect(html, 'and never breaks in the middle of the number').toContain('Kochi +91\u00a0(0)484\u00a0234\u00a05678')
  })
})

describe('WhatsApp', () => {
  it('opens a chat with the first message written', () => {
    expect(whatsapp('98470 86990')).toBe('https://wa.me/919847086990')
    const link = new URL(whatsapp('98470 86990', askAbout('Ring “A & B”?', 'https://kirthidiamonds.com/shop/ring'))!)
    expect(link.searchParams.get('text')).toBe('Hello. I would like to ask about Ring “A & B”?: https://kirthidiamonds.com/shop/ring')
    expect(whatsapp('12345')).toBeNull()
  })
  it('leads to each boutique, and to the number of the house only when no boutique has one', () => {
    const kochi = { id: 1, locality: 'Kochi', whatsapp: '+91 98470 86990' }, calicut = { id: 2, locality: 'Calicut', whatsapp: null }
    expect(chats([kochi, calicut], '+91 90000 00000').map((c) => [c.label, c.href])).toEqual([['WhatsApp Kochi', 'https://wa.me/919847086990']])
    expect(chats([calicut], '+91 90000 00000').map((c) => [c.label, c.href])).toEqual([['WhatsApp', 'https://wa.me/919000000000']])
    expect(chats([calicut], null)).toEqual([])
  })
})

describe('the towns in a sentence', () => {
  it('names each once', () => {
    const at = (...names: string[]) => names.map((locality) => ({ locality }))
    expect(towns(at('Calicut', 'Kochi'))).toBe('Calicut and Kochi')
    expect(towns(at('Kochi', 'Kochi', 'Calicut'))).toBe('Kochi and Calicut')
    expect(atTheBoutiques(at('Kochi', 'Calicut'))).toBe('at the boutiques in Kochi and Calicut')
    expect(atTheBoutiques(at('Kochi'))).toBe('at the boutique in Kochi')
    expect(atTheBoutiques([])).toBe('')
  })
})
