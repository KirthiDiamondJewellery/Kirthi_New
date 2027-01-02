import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LookFor, One } from '@/components/admin/LookFor'
import { answer } from '@/lib/lookAnswer'
import { finder, understood, type Sought } from '@/lib/lookFor'

/** One look for a person: what was typed, what counts as found, and the answer to the person. Everybody named here is made up. */
const read = (typed: string) => understood(typed) as Sought
/** Whether an entry with these boxes is found, and whether it is said to be surely this person. */
const found = (typed: string, ...boxes: string[]) => { const f = finder(read(typed)); return f.enough(boxes.reduce((bits, box) => bits | f.bits(box), 0)) }
const surely = (typed: string, box: string) => { const f = finder(read(typed)); return f.sure(f.bits(box)) }

describe('what was typed', () => {
  it('is told apart: a name, a number, an address', () => {
    expect(read('Mrs Anita Nair-Test, +91 98470-86990 anita.test@example.com')).toEqual({ words: ['Anita', 'Nair', 'Test'], asOne: 'AnitaNairTest', numbers: ['9847086990'], ends: [], parts: [], addresses: ['anita.test@example.com'], aside: ['Mrs'] })
    expect(read('  0484 111 2251 ')).toEqual({ words: [], asOne: '', numbers: ['4841112251'], ends: ['1112251'], parts: [], addresses: [], aside: [] })
    expect(read('+91 98470 86990 +971 50 123 4567, 1112251')).toMatchObject({ numbers: ['9847086990', '971501234567'], ends: ['01234567'], parts: ['1112251'] })
    expect(read('൯൮൪൭൦ ൮൬൯൯൦').numbers).toEqual(['9847086990'])
  })
  it('leaves titles and initials aside only when a name is there without them', () => {
    expect(read('Dr K. V. Anil and Smt. Bina')).toMatchObject({ words: ['Anil', 'Bina'], asOne: 'KVAnilBina', aside: ['Dr', 'K', 'V', 'and', 'Smt'] })
    expect(read('Om')).toMatchObject({ words: ['Om'], asOne: '', aside: [] })
    expect(read('Shri')).toMatchObject({ words: ['Shri'], aside: [] })
    for (const title of ['Adv.', 'Advocate', 'Prof', 'Prof.', 'Rev.', 'Capt', 'Col.', 'Maj', 'Doctor', 'ശ്രീ', 'ശ്രീമതി', 'ഡോ.']) expect(read(`${title} Anita Nair`), title).toMatchObject({ words: ['Anita', 'Nair'], asOne: 'AnitaNair' })
  })
  it('leaves aside what stands before a name or a number in a mail about a request, and takes none of it for a name', () => {
    expect(read('Name: Anita Test Phone: +91 98470 86990 Email: anita.test@example.com')).toMatchObject({ words: ['Anita', 'Test'], asOne: 'AnitaTest', numbers: ['9847086990'], aside: ['Name', 'Phone', 'Email'] })
    for (const before of ['Phone:', 'Tel.', 'Ph:', 'Mob-', 'Mobile', 'WhatsApp', 'Dr']) expect(read(`${before} 98470 86990`), before).toMatchObject({ words: [], numbers: ['9847086990'] })
  })
  it('of fewer than six figures is no telephone number, and alone it is sent back, since nothing found would mean nothing', () => {
    expect(read('Anita 12345')).toMatchObject({ words: ['Anita', '12345'], numbers: [], parts: [] })
    for (const typed of ['86990', '6990', '98470 ', '12']) expect(understood(typed), typed).toMatch(/^Type at least six figures of a number\./)
  })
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
  const shown = (e: object, list = 'bridal-stories') => renderToStaticMarkup(createElement(One, { list, theirs: false, tick: () => undefined, e: { id: 1, title: 'By the water', href: '/admin', sure: false, more: 0, goes: false, says: '', about: null, mentions: false, careful: null, places: [], notes: [], seen: false, open: ['/brides/by-the-water'], ...e } })).replace(/<[^>]*>/g, '|').replace(/\|+/g, '|')
  const bride = { name: 'The bride’s name', text: 'Anita Test', seen: true }, note = { name: 'Notes', text: 'Agreed by Anita Test.', seen: false }
  expect(shown({ places: [bride, note], seen: true })).toContain('|The bride’s name:| |Anita Test|Notes:| |Agreed by Anita Test.| (only staff see this)|Everybody can see it at| |/brides/by-the-water|')
  expect(shown({ places: [note] })).toContain('|Agreed by Anita Test.| (only staff see this)|Without this, everybody can see it at| |/brides/by-the-water|')
  expect(shown({ places: [note] }, 'media')).toContain('|Everybody can see the photograph or film at| |/brides/by-the-water|')
  // Where nobody sees anything of the entry, this is said once, and not beside every box.
  expect(shown({ places: [bride, note], open: [] })).toContain('|Anita Test|Notes:| |Agreed by Anita Test.|Only staff can see it.|')
  expect(shown({ places: [bride], open: [], notes: ['It is a draft. Only staff can see it.'] })).toContain('|Anita Test|It is a draft. Only staff can see it.|')
})
it('a request says when it was sent and with which number, and one that only mentions somebody says so beside the tick', () => {
  const shown = (e: object) => renderToStaticMarkup(createElement(One, { list: 'enquiries', theirs: false, tick: () => undefined, e: { id: 1, title: 'Anita Test', href: '/admin', sure: false, more: 0, goes: false, says: '', places: [], notes: [], seen: false, open: [], about: 'Sent on 3 May 2026 at 11:30 am with the number +91 98470 86990.', mentions: false, careful: null, ...e } })).replace(/<[^>]*>/g, '|').replace(/\|+/g, '|')
  expect(shown({})).toMatch(/^\|Anita Test\|Sent on 3 May 2026 at 11:30 am with the number \+91 98470 86990\.\|Only staff can see it\.\| It is this person\|$/)
  expect(shown({ mentions: true, careful: 'Look closely.' })).toMatch(/\|Only staff can see it\.\|Look closely\.\| This person is mentioned here\|$/)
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
  it('of one word is found when somebody wrote it as two, and nothing else is put together out of two', () => {
    for (const [typed, box] of [['Dsouza', "Mrs D'Souza"], ['DSouza', 'Maria D’Souza'], ['Anuraj', 'Anu  Raj'], ['Unnikrishnan', 'Unni Krishnan'], ['Unnikrishnan', 'unni-krishnan.jpg'], ['Annamaria', 'Anna-Maria'], ['ഉണ്ണികൃഷ്ണൻ', 'ഉണ്ണി കൃഷ്ണന്റെ']]) expect(found(typed, box), `${typed} in ${box}`).toBe(true)
    for (const [typed, box] of [['Kumaran', 'Mr Kumar and his wife'], ['Anilraj', 'Anil Rajan'], ['Dsouza', 'And so uza'], ['Omana', 'From Ana']]) expect(found(typed, box), `${typed} in ${box}`).toBe(false)
  })
  it('in Malayalam is found in both ways its letters are written, with an ending behind it, and out of a file name', () => {
    const old = { ൻ: 'ന്\u200d', ർ: 'ര്\u200d', ൽ: 'ല്\u200d', ൾ: 'ള്\u200d', ൺ: 'ണ്\u200d' }, before = (word: string) => word.replace(/[ൻർൽൾൺ]/g, (c) => old[c as keyof typeof old])
    for (const name of ['കുമാർ', 'രാജൻ', 'അനിൽ', 'പാർവതി', 'ഉണ്ണികൃഷ്ണൻ']) for (const [typed, box] of [[name, before(name)], [before(name), name], [before(name), before(name)]]) expect(found(typed, `ശ്രീ ${box}, കൊച്ചി`), `${name}, ${typed.length} and ${box.length} signs`).toBe(true)
    for (const [typed, box] of [['സീത', 'സീതയുടെ'], ['നായർ', 'നായരുടെ'], ['കുമാർ', 'കുമാറിന്റെ'], ['രാജൻ', 'രാജന്റെ'], ['ആന്റണി', 'ആൻറണി'], ['ആന്റണി', 'ആൻ്റണി'], ['ഗൗരി', 'ഗൌരി'], ['ഗൌരി', 'ഗൗരി']]) expect(found(typed, box), `${typed} in ${box}`).toBe(true)
    // The name of a file from a Mac has some signs in two parts.
    for (const name of ['തോമസ്', 'ഗൗരി', 'പൊന്നമ്മ', 'കോശി']) for (const box of [name, name.normalize('NFD')]) expect(found(name, box), name).toBe(true)
    for (const [typed, box] of [['സീത', 'പ്രസീത'], ['രാജൻ', 'രാജീവ്'], ['അനിൽ', 'അനിത']]) expect(found(typed, box), `${typed} in ${box}`).toBe(false)
  })
  it('is found with the letters of the north beneath which another one stands', () => { for (const [typed, box] of [['Soren', 'Søren'], ['Søren', 'Soren'], ['Lukasz', 'ŁUKASZ'], ['Đorđe', 'Djordje Dorde']]) expect(found(typed, box), `${typed} in ${box}`).toBe(true) })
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
    // Whoever sits in Kochi writes a number of Kochi without its area code.
    expect(found('0484 1112251', 'At home: 111 2251')).toBe(true)
  })
  it('is found with any dash in it, on both sides', () => {
    for (const dash of ['-', '\u2010', '\u2011', '\u2012', '\u2013', '\u2014', '\u2212', '\uff0d']) for (const [typed, box] of [[`98470${dash}86990`, '+919847086990'], ['98470 86990', `098470${dash}86990`], [`0484${dash}1112251`, '+914841112251']]) expect(surely(typed, box), `${typed} in ${box}`).toBe(true)
  })
  it('is found by a part of it, wherever in the number it stands, and then nobody says that it is surely this person', () => {
    for (const [typed, box] of [['984708', '+919847086990'], ['9847086', '098470-86990'], ['+91 98470 86', '98470 86990'], ['7086990', '+919847086990'], ['1112251', '0484 1112251'], ['098470 86', '+919847086990']]) { expect(found(typed, box), `${typed} in ${box}`).toBe(true); expect(surely(typed, box), `${typed} in ${box}`).toBe(false) }
    expect(found('984708', '+919847186990')).toBe(false)
  })
  it('is surely this person only as a whole number: from abroad with its country code, a landline with its area code', () => {
    for (const [typed, box] of [['98470 86990', '+919847086990'], ['+974 5512 3456', '00974 5512-3456'], ['+974 5512 3456', '+97455123456'], ['0484 1112251', '+914841112251'], ['4841112251', '0484 111 2251']]) expect(surely(typed, box), `${typed} in ${box}`).toBe(true)
    for (const [typed, box] of [['+974 5512 3456', '+96555123456'], ['+974 5512 3456', '5512 3456'], ['5512 3456', '+97455123456'], ['0484 1112251', '0495 1112251'], ['0484 1112251', '111 2251']]) { expect(found(typed, box), `${typed} in ${box}`).toBe(true); expect(surely(typed, box), `${typed} in ${box}`).toBe(false) }
  })
  it('from the Gulf is found with its country code and without, and with the zero that is dialled only there', () => {
    for (const typed of ['+971 50 123 4567', '00971501234567', '+971 (0)50 123 4567', '050 123 4567'])
      for (const box of ['+971501234567', '+971 (0)50-1234567', 'Has 050-123 4567 in Dubai']) expect(found(typed, box), `${typed} in ${box}`).toBe(true)
    for (const typed of ['+974 1112 3456', '1112 3456']) for (const box of ['+97411123456', '1112 3456']) expect(found(typed, box), `${typed} in ${box}`).toBe(true)
    for (const typed of ['+971 50 123 4567', '050 123 4567']) for (const box of ['+971501234568', '+971551234567']) expect(found(typed, box), `${typed} in ${box}`).toBe(false)
    expect(found('+971 50 123 4567', '+9715012345671')).toBe(false)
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
  it('is the same mailbox with a word behind a plus and without', () => {
    for (const [typed, box] of [['anita@example.com', 'anita+rings@example.com'], ['Anita+Rings@example.com', 'anita@example.com'], ['anita+a@example.com', 'anita+b@example.com']]) expect(surely(typed, box), `${typed} in ${box}`).toBe(true)
    expect(found('rings@example.com', 'anita+rings@example.com')).toBe(false)
  })
  it('holds no pattern of its own', () => { expect(found('a.+t%t@example.com', 'axxxt%t@example.com')).toBe(false); expect(found('a.+t%t@example.com', 'a.+t%t@example.com')).toBe(true) })
})

describe('the answer to the person', () => {
  const request = { says: 'Your request of 3 May 2026 at 11:30 am, with your name, your phone number and your message.', name: 'Anita Test' }
  const story = { says: 'The bridal story “By the water”. Everybody can see it at https://site.test/brides/by-the-water.' }
  const now = new Date('2026-12-26T06:00:00Z')

  it('says what was found, and leaves what is not known as a gap', () => {
    expect(answer([request, story], { found: 3, now })).toBe([
      'Dear Anita Test,',
      'On [day] you asked what we hold about you.',
      'This is what we hold:\n• Your request of 3 May 2026 at 11:30 am, with your name, your phone number and your message.\n• The bridal story “By the water”. Everybody can see it at https://site.test/brides/by-the-water.\n• [What there is in the mailbox, on WhatsApp and on paper. If there is nothing, take this line out.]',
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
  it('says one thing once, although it was found in fifty lines, and names each of two entries that sound the same', () => {
    const line = { says: 'Lines in the record of changes of our website.', once: true }
    expect(answer([line, request, line, request, line], { found: 5, now })).toContain(`This is what we hold:\n• Lines in the record of changes of our website.\n• ${request.says}\n• ${request.says}\n• [`)
  })
  it('leaves a gap for what was found and not shown', () => {
    expect(answer([request], { found: 50, rest: [{ name: 'Enquiries', n: 10 }], now })).toContain(`${request.says}\n• [And 10 more under Enquiries, which are not shown here. Look with more words, or go through that list, to see which of them belong to this person.]\n• [What there is in the mailbox`)
  })
  it('waits for somebody to say which of them it is', () => {
    expect(answer([], { found: 2, now })).toContain('This is what we hold:\n• [Tick above what belongs to this person. If nothing does, look for the first name alone, for the number and for the e-mail address too, before you write: We hold nothing about you on our website.]')
  })
  it('does not say by itself that nothing is held, because a story can carry the first name alone', () => {
    const nothing = answer([], { found: 0, now })
    expect(nothing).toMatch(/^Dear \[name\],/)
    expect(nothing.replace(/\[[^\]]*\]/g, '')).not.toMatch(/nothing|We use this|These companies|We delete/)
    expect(nothing).toContain('[Nothing was found with this. Look for the first name alone, for the number and for the e-mail address too, before you write: We hold nothing about you on our website.]\n[What there is in the mailbox, on WhatsApp and on paper. If there is nothing, take this line out.]')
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
