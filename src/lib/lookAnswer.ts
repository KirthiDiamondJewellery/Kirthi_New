import { indiaDate } from './india'
import { andList } from './text'

/** What the answer says of one entry. `goes` when the day on which it is deleted is set, and said, already. */
export type Told = { says: string; name?: string | null; goes?: boolean }

/** From this day on somebody can turn to the Data Protection Board of India. */
const BOARD = '2027-05-13'
const ELSEWHERE = '[What there is in the mailbox, on WhatsApp and on paper. If there is nothing, take this line out.]'

/**
 * The letter to somebody who has asked what the house holds about them. What the site cannot know stays a gap in square
 * brackets. `theirs` is what belongs to this person of all that was `found`, and `closed` the lists in which there is
 * more that only the owner can open.
 */
export function answer(theirs: Told[], { found, closed = [], contact, now }: { found: number; closed?: string[]; contact?: string | null; now: Date }): string {
  const rest = theirs.some((t) => t.goes)
  const held = [
    ...new Set(theirs.map((t) => t.says)),
    ...(found && !theirs.length ? ['[Tick above what belongs to this person. If nothing does, write that we hold nothing about them on our website.]'] : []),
    ...(closed.length ? [`[What the owner finds under ${andList(closed)}, which only they can open.]`] : []),
  ]
  return [
    `Dear ${theirs.find((t) => t.name)?.name ?? '[name]'},`,
    'On [day] you asked what we hold about you.',
    ...(held.length ? [
      ['This is what we hold:', ...[...held, ELSEWHERE].map((h) => `• ${h}`)].join('\n'),
      'We use this only to [what for, such as answering your request].',
      'These companies keep it for us: [host], [database] and [mail].',
      ...(theirs.length && theirs.every((t) => t.goes) ? [] : [`We delete ${rest ? 'the rest' : 'it'} on [day].`]),
    ] : [`We hold nothing about you on our website.\n${ELSEWHERE}`]),
    `If something is wrong or should be deleted, please tell ${contact || '[name, phone and e-mail address]'}.`,
    ...(indiaDate(now) >= BOARD ? ['If you are not content with our answer, you can complain to the Data Protection Board of India, https://dpbi.gov.in.'] : []),
  ].join('\n\n')
}
