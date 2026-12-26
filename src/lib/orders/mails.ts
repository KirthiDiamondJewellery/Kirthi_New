import type { MailContext, MailKind } from './contract'

/** The words of every mail (14.2), made from the order as it is at the moment of sending. Null means that it is no longer true and must not be sent. Not built yet (builder D): no mail has words. */
export const mailFor = (_kind: MailKind, _c: MailContext): { subject: string; text: string } | null => null
