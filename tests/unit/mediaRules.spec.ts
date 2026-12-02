import { describe, expect, it } from 'vitest'
import { provenanceProblems } from '@/lib/mediaRules'

const original = { alt: 'A ring on a bench', provenance: 'original', source: 'Studio name', takenOn: '2026-01-10' }

describe('provenanceProblems', () => {
  it('passes a complete original', () => expect(provenanceProblems(original)).toEqual([]))
  it('requires alt text', () => expect(provenanceProblems({ ...original, alt: ' ' })).toContain('Alt text is missing.'))
  it('requires a provenance value', () => expect(provenanceProblems({ alt: 'x' })).toContain('Provenance is not set.'))
  it('rejects any value other than the two allowed', () =>
    expect(provenanceProblems({ ...original, provenance: 'generated' })).toContain('Provenance is not set.'))
  it('requires photographer or source and date on an original', () =>
    expect(provenanceProblems({ alt: 'x', provenance: 'original' })).toEqual([
      'Photographer or source is missing.',
      'The date the photograph or film was made is missing.',
    ]))
  it('requires source original, tool, note and owner approval on an AI-extended item', () =>
    expect(provenanceProblems({ alt: 'x', provenance: 'ai-extended' })).toEqual([
      'The source original is not linked.',
      'The tool used is not named.',
      'The note of what was done is missing.',
      'The owner’s approval is not recorded.',
    ]))
  it('passes a complete AI-extended item', () =>
    expect(
      provenanceProblems({
        alt: 'x', provenance: 'ai-extended', sourceOriginal: 12, aiTool: 'Tool', aiNote: 'Extended the background',
        approvedBy: 'Shekar', approvedOn: '2026-02-01',
      }),
    ).toEqual([]))
  it('requires a poster frame on film', () =>
    expect(provenanceProblems({ ...original, mimeType: 'video/mp4' })).toContain('Film needs a poster frame.'))
})
