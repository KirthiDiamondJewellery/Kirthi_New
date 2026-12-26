import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LookFor, One } from '@/components/admin/LookFor'
import { answer } from '@/lib/lookAnswer'
import { finder, understood, type Sought } from '@/lib/lookFor'

/** One look for a person: what was typed, what counts as found, and the answer to the person. Everybody named here is made up. */
const read = (typed: string) => understood(typed) as Sought
/** Whether an entry with these boxes is found. */
const found = (typed: string, ...boxes: string[]) => { const f = finder(read(typed)); return f.enough(boxes.reduce((bits, box) => bits | f.bits(box), 0)) }

describe('what was typed', () => {
  it('is told apart: a name, a number, an address', () => {
    expect(read('Mrs Anita Nair-Test, +91 98470-86990 anita.test@example.com')).toEqual({ words: ['Anita', 'Nair', 'Test'], asOne: 'AnitaNairTest', numbers: ['9847086990'], addresses: ['anita.test@example.com'], aside: ['Mrs'] })
    expect(read('  0484 111 2251 ')).toEqual({ words: [], asOne: '', numbers: ['4841112251'], addresses: [], aside: [] })
    expect(read('+91 98470 86990 +971 50 123 4567, 1112251').numbers).toEqual(['9847086990', '01234567', '1112251'])
    expect(read('൯൮൪൭൦ ൮൬൯൯൦').numbers).toEqual(['9847086990'])
  })
  it('leaves titles and initials aside only when a name is there without them', () => {
    expect(read('Dr K. V. Anil and Smt. Bina')).toMatchObject({ words: ['Anil', 'Bina'], asOne: 'KVAnilBina', aside: ['Dr', 'K', 'V', 'and', 'Smt'] })
    expect(read('Om')).toMatchObject({ words: ['Om'], asOne: '', aside: [] })
    expect(read('Shri')).toMatchObject({ words: ['Shri'], aside: [] })
  })
  it('of fewer than six figures is no telephone number', () => expect(read('Anita 12345')).toMatchObject({ words: ['Anita', '12345'], numbers: [] }))
  it('is sent back with what to do when nothing can be looked for', () => {
    for (const typed of ['', '   ', '...', '@']) expect(understood(typed)).toMatch(/^Type a name, a number or an e-mail address\.$/)
    expect(understood('A')).toMatch(/one letter/i)
    expect(understood('98470 86990 90000 12345')).toMatch(/comma between two numbers/)
    expect(understood('word '.repeat(9))).toMatch(/more than a name/i)
    expect(understood('x'.repeat(201))).toMatch(/more than a name/i)
  })
})

it('what is typed has no way into an address: its box has no name, and nothing can be sent before the page is ready', () => {
  const page = renderToStaticMarkup(createElement(LookFor))
  expect(page).toMatch(/<input [^>]*id="look-for"/); expect(page).not.toMatch(/<input [^>]*\bname=/); expect(page).toMatch(/<input [^>]*autoComplete="off"/i)
  expect(page).toMatch(/<button type="submit"[^>]* disabled=""/)
})

it('an entry says where everybody can see it, and says so too when the person does not stand in what they see', () => {
  const shown = (e: object, list = 'bridal-stories') => renderToStaticMarkup(createElement(One, { list, theirs: false, tick: () => undefined, e: { id: 1, title: 'By the water', href: '/admin', sure: false, more: 0, goes: false, says: '', places: [], notes: [], seen: false, open: ['/brides/by-the-water'], ...e } })).replace(/<[^>]*>/g, '|').replace(/\|+/g, '|')
  const bride = { name: 'The bride’s name', text: 'Anita Test', seen: true }, note = { name: 'Notes', text: 'Agreed by Anita Test.', seen: false }
  expect(shown({ places: [bride, note], seen: true })).toContain('|The bride’s name:| |Anita Test|Notes:| |Agreed by Anita Test.| (only staff see this)|Everybody can see it at| |/brides/by-the-water|')
  expect(shown({ places: [note] })).toContain('|Agreed by Anita Test.| (only staff see this)|Without this, everybody can see it at| |/brides/by-the-water|')
  expect(shown({ places: [note] }, 'media')).toContain('|Everybody can see the photograph or film at| |/brides/by-the-water|')
  // Where nobody sees anything of the entry, this is said once, and not beside every box.
  expect(shown({ places: [bride, note], open: [] })).toContain('|Anita Test|Notes:| |Agreed by Anita Test.|Only staff can see it.|')
  expect(shown({ places: [bride], open: [], notes: ['It is a draft. Only staff can see it.'] })).toContain('|Anita Test|It is a draft. Only staff can see it.|')
})

describe('a name', () => {
  it('is found whatever its capitals and accents are', () => {
    for (const box of ['anita test', 'ANITA TEST', 'Test, Anita', 'With Ánita and Joe Tést', 'Ani\u0301ta Test', 'https://site.test/brides/anita-test']) expect(found('Anita Test', box), box).toBe(true)
    expect(found('José', 'Mr Jose came')).toBe(true)
    expect(found('അനിത', 'കൊച്ചി, അനിത')).toBe(true)
  })
  it('may stand in several boxes of one entry, but all of it has to be there', () => {
    expect(found('Anita Test', 'Anita', 'the Test family')).toBe(true)
    expect(found('Anita Test', 'Anita', 'the other family')).toBe(false)
    expect(found('Anita Test', 'Anitha Test')).toBe(false)
  })
  it('of four letters or more is found inside a longer word, a shorter one only as a word', () => {
    expect(found('Anil', 'Anilkumar')).toBe(true)
    for (const box of ['Anu', 'anu-and-raj', 'With Anu.', '“Anu”', 'anu_1.jpg', 'consent-anu2.pdf']) expect(found('Anu', box), box).toBe(true)
    for (const box of ['Anupama', 'Ánupama', 'Manu', 'January', 'അനു']) expect(found('Anu', box), box).toBe(false)
  })
  it('of two words is found when somebody wrote it as one', () => { expect(found('Anu Raj', 'Mrs Anuraj')).toBe(true); expect(found('Om Raj', 'Omraj')).toBe(true); expect(found('Anu Raj', 'Anupama and Raju')).toBe(false) })
  it('of figures alone is found as it stands, not inside a longer number', () => { expect(found('House 12345', 'House 12345, Kochi')).toBe(true); expect(found('House 12345', 'House, 9123456')).toBe(false) })
  it('says nothing about a telephone number, nor a number about a name', () => {
    const f = finder(read('Anita 98470 86990'))
    expect(f.sure(f.bits('Anita'))).toBe(false)
    expect(f.sure(f.bits('098470 86990'))).toBe(true)
    expect([f.enough(f.bits('Anita')), f.enough(f.bits('098470 86990'))]).toEqual([true, true])
  })
})

describe('a number', () => {
  it('is found by its last ten figures, however it was written', () => {
    for (const typed of ['98470 86990', '+91 98470 86990', '09847086990', '0091-9847086990'])
      for (const box of ['+919847086990', '98470 86990', '098470-86990', '(+91) 98470.86990', 'Call 98 47 08 69 90 after six', '98470/86990.', '൯൮൪൭൦ ൮൬൯൯൦', 'tel:+919847086990']) expect(found(typed, box), `${typed} in ${box}`).toBe(true)
    expect(found('0484 1112251', '+91 484 111 2251')).toBe(true)
    expect(found('1112251', '+91 484 111 2251')).toBe(true)
  })
  it('from the Gulf is found with its country code and without, and with the zero that is dialled only there', () => {
    for (const typed of ['+971 50 123 4567', '00971501234567', '+971 (0)50 123 4567', '050 123 4567'])
      for (const box of ['+971501234567', '+971 (0)50-1234567', 'Has 050-123 4567 in Dubai']) expect(found(typed, box), `${typed} in ${box}`).toBe(true)
    for (const typed of ['+974 1112 3456', '1112 3456']) for (const box of ['+97411123456', '1112 3456']) expect(found(typed, box), `${typed} in ${box}`).toBe(true)
    for (const typed of ['+971 50 123 4567', '050 123 4567']) for (const box of ['+971501234568', '+971551234567', '+9715012345671']) expect(found(typed, box), `${typed} in ${box}`).toBe(false)
  })
  it('is not found in another, nor put together out of two', () => {
    for (const box of ['98470869901', '9847086991', '98470 and some time later 86990', '98470869']) expect(found('98470 86990', box), box).toBe(false)
  })
})

describe('an address', () => {
  it('is found whatever its capitals are, and only as a whole', () => {
    for (const box of ['Anita@Example.com', 'Write to anita@example.com.', 'mailto:anita@example.com', '<anita@example.com>']) expect(found('ANITA@example.com', box), box).toBe(true)
    for (const box of ['banita@example.com', 'b.anita@example.com', 'anita@example.com.au', 'anita@example.community', 'anita@exampleXcom']) expect(found('anita@example.com', box), box).toBe(false)
  })
  it('holds no pattern of its own', () => { expect(found('a.+t%t@example.com', 'axxxt%t@example.com')).toBe(false); expect(found('a.+t%t@example.com', 'a.+t%t@example.com')).toBe(true) })
})

describe('the answer to the person', () => {
  const request = { says: 'Your request of 3 May 2026, with your name, your phone number and your message.', name: 'Anita Test' }
  const story = { says: 'The bridal story “By the water”. Everybody can see it at https://site.test/brides/by-the-water.' }
  const now = new Date('2026-12-26T06:00:00Z')

  it('says what was found, and leaves what is not known as a gap', () => {
    expect(answer([request, story], { found: 3, now })).toBe([
      'Dear Anita Test,',
      'On [day] you asked what we hold about you.',
      'This is what we hold:\n• Your request of 3 May 2026, with your name, your phone number and your message.\n• The bridal story “By the water”. Everybody can see it at https://site.test/brides/by-the-water.\n• [What there is in the mailbox, on WhatsApp and on paper. If there is nothing, take this line out.]',
      'We use this only to [what for, such as answering your request].',
      'These companies keep it for us: [host], [database] and [mail].',
      'We delete it on [day].',
      'If something is wrong or should be deleted, please tell [name, phone and e-mail address].',
    ].join('\n\n'))
  })
  it('names the person who answers complaints, once the house has entered one', () => expect(answer([request], { found: 1, contact: 'Meera Test, 0484 0000000', now })).toMatch(/please tell Meera Test, 0484 0000000\.$/))
  it('does not ask for a day of deletion that was set already', () => {
    const goes = { says: 'Your request of 3 May 2026. We delete it on 5 January 2027.', goes: true }
    expect(answer([goes], { found: 1, now })).not.toContain('on [day].')
    expect(answer([goes, story], { found: 2, now })).toContain('We delete the rest on [day].')
  })
  it('says one thing once, although it was found in fifty lines', () => {
    const line = { says: 'Lines in the record of changes of our website.' }
    expect(answer([line, request, line, line], { found: 4, now })).toContain('This is what we hold:\n• Lines in the record of changes of our website.\n• Your request of 3 May 2026, with your name, your phone number and your message.\n• [')
  })
  it('waits for somebody to say which of them it is, and says so when nothing was found at all', () => {
    expect(answer([], { found: 2, now })).toContain('This is what we hold:\n• [Tick above what belongs to this person. If nothing does, write that we hold nothing about them on our website.]')
    const nothing = answer([], { found: 0, now })
    expect(nothing).toMatch(/^Dear \[name\],/)
    expect(nothing).toContain('We hold nothing about you on our website.\n[What there is in the mailbox, on WhatsApp and on paper. If there is nothing, take this line out.]')
    expect(nothing).not.toMatch(/We use this|These companies|We delete/)
  })
  it('leaves a gap for what only the owner can open, also when nothing else was found', () => {
    const gap = '[What the owner finds under Team and Record of changes, which only they can open.]'
    expect(answer([request], { found: 1, closed: ['Team', 'Record of changes'], now })).toContain(`your message.\n• ${gap}\n• [What there is in the mailbox`)
    const alone = answer([], { found: 0, closed: ['Team', 'Record of changes'], now })
    expect(alone).toContain(`This is what we hold:\n• ${gap}\n`); expect(alone).not.toMatch(/nothing about|Tick above/)
  })
  it('names the Data Protection Board from the day on which it can be asked, not before', () => {
    expect(answer([request], { found: 1, now: new Date('2027-05-12T18:00:00Z') })).not.toContain('Data Protection Board')
    expect(answer([request], { found: 1, now: new Date('2027-05-12T19:00:00Z') })).toMatch(/you can complain to the Data Protection Board of India, https:\/\/dpbi\.gov\.in\.$/)
  })
  it('promises nothing and has no dash in it', () => expect(answer([request, story], { found: 2, now })).not.toMatch(/30 days|within|[\u2013\u2014]| - |!/))
})
