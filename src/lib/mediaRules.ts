export type MediaLike = {
  alt?: string | null
  provenance?: string | null
  source?: string | null
  takenOn?: string | null
  sourceOriginal?: unknown
  aiTool?: string | null
  aiNote?: string | null
  approvedBy?: string | null
  approvedOn?: string | null
  mimeType?: string | null
  poster?: unknown
}

const has = (v: unknown) => (typeof v === 'string' ? v.trim().length > 0 : v !== null && v !== undefined)

/**
 * Why a media item cannot appear on a published page. An empty list means it can.
 * There are two kinds of provenance and no third: nothing made from nothing is ever publishable.
 */
export function provenanceProblems(m: MediaLike): string[] {
  const out: string[] = []
  if (!has(m.alt)) out.push('Alt text is missing.')
  if (m.provenance === 'original') {
    if (!has(m.source)) out.push('Photographer or source is missing.')
    if (!has(m.takenOn)) out.push('The date the photograph or film was made is missing.')
  } else if (m.provenance === 'ai-extended') {
    if (!has(m.sourceOriginal)) out.push('The source original is not linked.')
    if (!has(m.aiTool)) out.push('The tool used is not named.')
    if (!has(m.aiNote)) out.push('The note of what was done is missing.')
    if (!has(m.approvedBy) || !has(m.approvedOn)) out.push('The owner’s approval is not recorded.')
  } else {
    out.push('Provenance is not set.')
  }
  if (m.mimeType?.startsWith('video/') && !has(m.poster)) out.push('Film needs a poster frame.')
  return out
}
