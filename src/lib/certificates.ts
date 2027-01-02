import type { Document } from '@/payload-types'

/** What a visitor is told of a paper that may be opened: never its name or where it lies. */
export type OpenPaper = Pick<Document, 'id' | 'mimeType' | 'filesize'>
/** Whether visitors may open a paper at all: a certificate, and only while an editor or the owner has said so. */
export const openToAll = (paper: { kind?: unknown; visitorsMayOpen?: unknown; deletedAt?: unknown }) => paper.kind === 'Certificate' && paper.visitorsMayOpen === true && !paper.deletedAt
export const certificateDoor = (id: number | string) => `/api/documents/${id}/certificate`

/** How the numbers of the two laboratories look, without blanks, hyphens and the name of the laboratory: figures alone, or at IGI figures with a few letters before or among them. */
const LABS = {
  GIA: { looks: /^\d{7,10}$/, at: 'https://www.gia.edu/report-check?reportno=' },
  IGI: { looks: /^(?=(?:.*\d){5})[A-Z0-9]{7,14}$/, at: 'https://www.igi.org/verify-your-report/?r=' },
}
/** The page on which the laboratory itself says what it wrote. None when the number does not look like one of theirs: the link would lead to an error. */
export function checkAt(lab: string | null | undefined, number: string | null | undefined): { says: string; href: string } | null {
  const its = LABS[lab as keyof typeof LABS], signs = (number ?? '').toUpperCase().replace(/[\s\p{Pd}\p{Cf}]/gu, '').replace(new RegExp(`^${lab}`), '')
  return its?.looks.test(signs) ? { says: `Check it at ${lab}`, href: its.at + signs } : null
}

export const sizeInWords = (bytes: number | null | undefined) => (!bytes ? null : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}\u00a0KB` : `${(bytes / 1024 / 1024).toFixed(1)}\u00a0MB`)
export const ENDING: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }
