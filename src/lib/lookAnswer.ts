import { indiaDate } from './india'
import { andList } from './text'

/** What the answer says of one entry. `goes` when the day on which it is deleted is set, and said, already, and `once` when its line speaks for every entry of its list. */
export type Told = { says: string; name?: string | null; goes?: boolean; once?: boolean }

/** From this day on somebody can turn to the Data Protection Board of India. */
const BOARD = '2027-05-13'
const ALSO = 'for the first name alone, for the number and for the e-mail address too, before you write: We hold nothing about you on our website.'
const ELSEWHERE = '[What there is in the mailbox, on WhatsApp and on paper. If there is nothing, take this line out.]'

/**
 * The letter to somebody who has asked what the house holds about them. What the site cannot know stays a gap in square
 * brackets, also that nothing is held: a story can carry the first name alone, a name can be spelt in many ways, and a
 * number can be an old one. `theirs` is what belongs to this person of all that was `found`, `rest` the lists in which more
 * was found than is shown, and `closed` those in which there is more that only the owner can open.
 */
export function answer(theirs: Told[], { found, rest = [], closed = [], contact, now }: { found: number; rest?: { name: string; n: number }[]; closed?: string[]; contact?: string | null; now: Date }): string {
  const some = theirs.some((t) => t.goes)
  const held = [
    ...theirs.filter((t, i) => !t.once || theirs.findIndex(({ says }) => says === t.says) === i).map((t) => t.says),
    ...(found && !theirs.length ? [`[Tick above what belongs to this person. If nothing does, look ${ALSO}]`] : []),
    ...rest.map(({ name, n }) => `[And ${n} more under ${name}, which are not shown here. Look with more words, or go through that list, to see which of them belong to this person.]`),
    ...(closed.length ? [`[What the owner finds under ${andList(closed)}, which only they can open.]`] : []),
  ]
  return [
    `Dear ${theirs.find((t) => t.name)?.name ?? '[name]'},`,
    'On [day] you asked what we hold about you.',
    ...(held.length ? [
      ['This is what we hold:', ...[...held, ELSEWHERE].map((h) => `• ${h}`)].join('\n'),
      'We use this only to [what for, such as answering your request].',
      'These companies keep it for us: [host], [database] and [mail].',
      ...(theirs.length && theirs.every((t) => t.goes) ? [] : [`We delete ${some ? 'the rest' : 'it'} on [day].`]),
    ] : [`[Nothing was found with this. Look ${ALSO}]\n${ELSEWHERE}`]),
    `If something is wrong or should be deleted, please tell ${contact || '[name, phone and e-mail address]'}.`,
    ...(indiaDate(now) >= BOARD ? ['If you are not content with our answer, you can complain to the Data Protection Board of India, https://dpbi.gov.in.'] : []),
  ].join('\n\n')
}
