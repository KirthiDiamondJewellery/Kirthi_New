import { describe, expect, it } from 'vitest'
import { mayBeShown, provenanceProblems, soundProblems, standing } from '@/lib/mediaRules'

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
        approved: true, approvedBy: 'The owner', approvedOn: '2026-02-01',
      }),
    ).toEqual([]))
  it('does not take a name for an approval', () =>
    expect(provenanceProblems({ alt: 'x', provenance: 'ai-extended', sourceOriginal: 12, aiTool: 'Tool', aiNote: 'Longer', approvedBy: 'Somebody', approvedOn: '2026-02-01' })).toEqual(['The owner’s approval is not recorded.']))
  it('requires a poster frame on film', () =>
    expect(provenanceProblems({ ...original, mimeType: 'video/mp4' })).toContain('Film needs a poster frame.'))
  it('holds back what was taken off the site, and what may no longer be used', () => {
    const at = (iso: string) => new Date(iso)
    const until = { ...original, readyToPublish: true, rightsExpire: '2026-03-01T12:00:00.000Z' }
    // The last day counts, in India: there it is over at half past six in the evening by world time.
    expect(provenanceProblems(until, at('2026-03-01T18:29:00Z'))).toEqual([])
    expect(provenanceProblems(until, at('2026-03-01T18:31:00Z'))).toEqual(['The right to use it ended on 1 March 2026.'])
    expect([mayBeShown(until, at('2026-03-01T18:29:00Z')), mayBeShown(until, at('2026-03-01T18:31:00Z'))]).toEqual([true, false])
    expect(provenanceProblems({ ...original, withheld: true })).toEqual(['It was taken off the site on purpose.'])
    expect([mayBeShown({ ...original, readyToPublish: true, withheld: true }), mayBeShown({ ...original, readyToPublish: false }), mayBeShown(original)]).toEqual([false, false, false])
  })
})

describe('what is said in a film', () => {
  const film = { ...original, mimeType: 'video/mp4', poster: 8 }, says = ['This film has sound. Add its captions, or tick “Nobody speaks in this film”.']
  it('is asked for when the film has sound, or when nobody can tell', () => {
    expect(soundProblems(film)).toEqual(says); expect(soundProblems({ ...film, silent: false, captions: ' ' })).toEqual(says)
    expect(standing(film).readyToPublish).toBe(false)
  })
  it('is there as captions, or there is nothing to say', () => {
    for (const more of [{ captions: 'WEBVTT' }, { nobodySpeaks: true }, { silent: true }]) { expect(soundProblems({ ...film, ...more })).toEqual([]); expect(standing({ ...film, ...more }).readyToPublish).toBe(true) }
    expect(soundProblems(original)).toEqual([])
  })
  it('does not take a film off the site that was there before anybody asked for it', () => {
    expect(standing(film, null, true).readyToPublish).toBe(true)
    // Anything else that is missing does.
    expect(standing({ ...film, alt: '' }, null, true).readyToPublish).toBe(false)
  })
})
