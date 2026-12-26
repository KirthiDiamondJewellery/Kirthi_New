import { describe, expect, it } from 'vitest'
import { addressLine, sentences, street, tie, withHouse } from '@/lib/text'

describe('words that are put together from several boxes', () => {
  it('are sentences, each with one mark at its end', () => {
    expect(sentences('On the bench', 'Photograph: the house')).toBe('On the bench. Photograph: the house')
    expect(sentences('Which one?', 'Read on')).toBe('Which one? Read on')
    expect(sentences('Which “fire”?', 'The house')).toBe('Which “fire”? The house')
    expect(sentences('Said and done.', null, ' ', 'More')).toBe('Said and done. More')
    expect([sentences('Alone'), sentences(null, 'Alone'), sentences(undefined, '')]).toEqual(['Alone', 'Alone', ''])
  })
  it('name the house once behind a title', () => {
    expect(withHouse('GIA or IGI: which should you choose?', 'The House')).toBe('GIA or IGI: which should you choose? The House')
    expect(withHouse('The Boutique', 'The House')).toBe('The Boutique. The House')
    expect(withHouse('Celebrated craftsmanship.', 'The House')).toBe('Celebrated craftsmanship. The House')
    expect(withHouse('Rings by The House, Kochi', 'The House')).toBe('Rings by The House, Kochi')
  })
  it('keep the lines of an address apart', () => {
    expect(street('61/11508A, Opposite Federal Bank\nPuthiyara')).toBe('61/11508A, Opposite Federal Bank, Puthiyara')
    expect(street(' 1 Test Road, \r\n\n Second floor ,\n')).toBe('1 Test Road, Second floor')
    expect(addressLine({ streetAddress: 'By Pass Road\nPalarivattom', locality: 'Kochi', postalCode: '682024' })).toBe('By Pass Road, Palarivattom, Kochi 682024')
    expect(addressLine({ streetAddress: '1 Test Road', locality: 'Kochi' })).toBe('1 Test Road, Kochi')
  })
})

describe('a number in a text', () => {
  // Written with ~ where a line may not break, so that the difference can be seen here.
  const held = (s: string) => tie(s).replaceAll('\u00a0', '~')
  it('stays on one line with what belongs to it', () => {
    expect(held('A bridal set takes 2 to 4 weeks, a solitaire 2 weeks.')).toBe('A bridal set takes 2~to~4~weeks, a solitaire 2~weeks.')
    expect(held('It weighs 4.2 g, in 18 karat gold, with 0.30 ct and 12 rubies.')).toBe('It weighs 4.2~g, in 18~karat gold, with 0.30~ct and 12~rubies.')
    expect(held('Open 10:00 to 19:00, on Sunday 10 am to 1.30 pm.')).toBe('Open 10:00~to~19:00, on Sunday 10~am~to~1.30~pm.')
    expect(held('Call +91 98470 00001 or 0484 234 5678.')).toBe('Call +91~98470~00001 or 0484~234~5678.')
    expect(held('Kochi 682024, Calicut, Kerala 673004')).toBe('Kochi~682024, Calicut, Kerala~673004')
    expect(held('Rs 1,20,000, or ₹ 500 to 1,000, plus 3 %')).toBe('Rs~1,20,000, or ₹~500~to~1,000, plus 3~%')
    expect(held('On 12 November 2026, in a box of 5 x 7 cm, with 2 × round')).toBe('On 12~November 2026, in a box of 5~x~7~cm, with 2~× round')
  })
  // Held together, these are longer than a narrow column, and the browser would break them in the middle of a number.
  it('stays whole where a range, a row or a name is long: the line then breaks between two numbers', () => {
    expect(held('From ₹ 2,45,000 to 3,10,000')).toBe('From ₹~2,45,000 to 3,10,000')
    expect(held('Call 0484 234 5678 or 0484 234 5679.')).toBe('Call 0484~234~5678 or 0484~234~5679.')
    expect(held('1,20,000 and 1,50,000 rupees')).toBe('1,20,000 and 1,50,000~rupees')
    expect(held('A stone of 12.5 x 14.2 x 8.6 mm')).toBe('A stone of 12.5 x 14.2 x 8.6~mm')
    expect(held('Open 10:00 am to 7:00 pm')).toBe('Open 10:00~am to 7:00~pm')
    expect(held('Sizes 6 7 8 9 10 11 12 13 14')).toBe('Sizes 6 7 8 9 10 11 12 13 14')
    expect(held('Thiruvananthapuram 695036 and Kozhikode 673001')).toBe('Thiruvananthapuram 695036 and Kozhikode~673001')
    // No-break spaces that came with a pasted text, one at the start of a line and two in a row.
    expect(held('\u00a0Open:\u00a0\u00a010:00 am to 7:00 pm')).toBe('~Open:~~10:00~am to 7:00~pm')
    for (const s of ['From ₹ 2,45,000 to 3,10,000', 'Sizes 6 7 8 9 10 11 12 13 14', 'Open 10:00 am to 7:00 pm']) expect(tie(tie(s))).toBe(tie(s))
  })
  // The largest letters leave room for fourteen of them on the narrowest phone, a word as long as "Thirumangalyam".
  it('holds less together in a title', () => {
    const title = (s: string) => tie(s, 'title').replaceAll('\u00a0', '~')
    expect(title('Open 10:00 to 19:00, a ring in 2 to 4 weeks')).toBe('Open 10:00~to~19:00, a ring in 2~to~4~weeks')
    expect(title('With 3 to 12 diamonds')).toBe('With 3 to 12~diamonds')
    expect(title('Bangles of 22 and 24 karat')).toBe('Bangles of 22 and 24~karat')
    expect(title('Call +91 98470 00001')).toBe('Call +91 98470 00001')
    expect(title('After 108 commissions')).toBe('After 108 commissions')
    expect([held('With 3 to 12 diamonds'), held('From 12 to 16 November')]).toEqual(['With 3~to~12~diamonds', 'From 12 to 16~November'])
    const words = '3 to 12 diamonds', short = '3 to 12\u00a0diamonds', long = '3\u00a0to\u00a012\u00a0diamonds'
    expect(tie({ heading: words, text: words, items: [{ title: words, name: words, value: words }], cta: { headline: words, label: words } })).toEqual({ heading: short, text: long, items: [{ title: short, name: short, value: long }], cta: { headline: short, label: long } })
  })
  it('leaves every other line to break where it will', () => {
    for (const s of ['In 1975 the family entered the trade.', 'The report GIA 2141234567 names it.', 'Four weeks from the drawing.', 'At 10:00 the door opens.', 'https://example.com/a 2 b', '/files/ring 12 mm.jpg', 'tel:+91 98470 00001', 'mailto:name@test.invalid?subject=2 weeks', '']) expect(held(s)).toBe(s)
    // A long row of signs held together, as a paste from another program can bring, is looked at once and not again from every sign.
    const row = '×\u00a0'.repeat(50000), from = performance.now()
    expect(tie(row)).toBe(row)
    expect(performance.now() - from).toBeLessThan(3000)
  })
  it('is tied in every text of an entry, and the entry itself is left as it was', () => {
    const day = new Date(0), entry = { id: 7, title: '2 weeks', at: day, link: '/a 2 b', none: null, rows: [{ value: '4 g' }], body: { root: { children: [{ type: 'text', text: '10:00 to 19:00', format: 1 }] } } }
    const was = JSON.stringify(entry), out = tie(entry)
    expect([out.id, out.title, out.link, out.none, out.rows[0].value, out.body.root.children[0]]).toEqual([7, '2\u00a0weeks', '/a 2 b', null, '4\u00a0g', { type: 'text', text: '10:00\u00a0to\u00a019:00', format: 1 }])
    expect(out.at).toBe(day)
    expect(JSON.stringify(entry)).toBe(was)
    expect(tie(out)).toEqual(out)
  })
})
