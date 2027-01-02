import { certificateDoor, checkAt, ENDING, type OpenPaper, sizeInWords } from '@/lib/certificates'

type Props = { lab?: string | null; number?: string | null; file?: unknown }
/** A paper that visitors may open. Any other was taken out before (src/lib/shown.ts), or is only its number. */
const paperOf = (file: unknown) => (file && typeof file === 'object' && 'id' in file ? (file as OpenPaper) : null)
export const hasCertificate = ({ lab, number, file }: Props) => Boolean(lab || number || paperOf(file))

/** The certificate of a piece, on its page and in a section: laboratory and number, where the laboratory confirms it, and the paper itself. */
export function Certificate({ lab, number, file }: Props) {
  const check = checkAt(lab, number), paper = paperOf(file)
  return (
    <>
      {lab || number ? <p className="report">{[lab && lab !== 'Other' ? `${lab} report` : 'Report', number].filter(Boolean).join(' ')}</p> : null}
      {check || paper ? (
        <p className="checks">
          {check ? <a href={check.href}>{check.says}</a> : null}
          {check && paper ? ' ' : null}
          {paper ? <a href={certificateDoor(paper.id)}>{`Open the certificate (${[ENDING[paper.mimeType ?? '']?.toUpperCase(), sizeInWords(paper.filesize)].filter(Boolean).join(', ')})`}</a> : null}
        </p>
      ) : null}
    </>
  )
}
