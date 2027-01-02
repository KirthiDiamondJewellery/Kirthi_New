import { describe, expect, it } from 'vitest'
import { FIRST_KINDS, kindKey, kindOfPiece, kindsAmong, type KindPiece } from '@/lib/kinds'

/** So many pieces of each kind, all of them there to take home unless it says otherwise. */
const some = (of: Record<string, number>, x: Partial<KindPiece> = {}, from = 0): KindPiece[] => Object.entries(of).flatMap(([category, n]) => Array.from({ length: n }, () => ({ category, ...x }))).map((p, i) => ({ id: from + i + 1, availability: 'available', sold: false, ...p }))
const names = (pieces: KindPiece[], words?: Parameters<typeof kindsAmong>[1]) => kindsAmong(pieces, words)?.kinds.map((k) => [k.name, k.slug, k.ids.length, k.listed])

describe('the kind of a piece', () => {
  it('is the same however the word is written', () => {
    for (const all of [['Ring', 'ring', 'Rings ', ' RING', 'rings.'], ['Nose pin', 'nose-pin', 'Nosepins', 'NOSE  PIN'], ['Brooch', 'brooches'], ['Anklet', 'anklets'], ['Ring & pendant', 'ring/pendant', 'Ring and Pendant', 'RING AND PENDANTS'], ['മോതിരം', ' മോതിരം '], ['Cufflinks', 'cufflink']]) expect([all, new Set(all.map(kindKey)).size]).toEqual([all, 1])
    expect(new Set(['Ring', 'Earrings', 'Nose ring', 'മോതിരം', 'മാല', 'Glass', 'Gla', 'Band'].map(kindKey)).size).toBe(8)
    expect([null, '', '  ', '&', '-'].map((w) => kindKey(w))).toEqual(['', '', '', '', ''])
  })
  it('has the plural as its name when the word is one of the first list, and is otherwise called as it was typed', () => {
    expect(FIRST_KINDS.slice(0, 10)).toEqual(['Ring', 'Earrings', 'Necklace', 'Pendant', 'Bangle', 'Bracelet', 'Nose pin', 'Mangalsutra', 'Chain', 'Bridal set'])
    const all = some({ ring: 3, earrings: 3, Necklace: 1, Pendant: 1, Bangle: 1, Bracelet: 1, 'nose pin': 1, Mangalsutra: 1, chain: 1, 'bridal set': 1, 'Toe ring': 1 })
    expect(names(all)?.map(([name, slug]) => `${name} ${slug}`)).toEqual(['Rings rings', 'Earrings earrings', 'Necklaces necklaces', 'Pendants pendants', 'Bangles bangles', 'Bracelets bracelets', 'Nose pins nose-pins', 'Mangalsutras mangalsutras', 'Chains chains', 'Bridal sets bridal-sets', 'Toe ring toe-ring'])
  })
  it('of the house is called as most of its pieces say, and keeps one address whatever they say', () => {
    const more = some({ Ring: 6, Pendant: 6 })
    expect(names([...more, ...some({ Anklets: 2, anklet: 1 }, {}, 50)])?.at(-1)).toEqual(['Anklets', 'anklet', 3, true])
    expect(names([...more, ...some({ anklet: 2, Anklets: 1 }, {}, 50)])?.at(-1)).toEqual(['anklet', 'anklet', 3, true])
  })
  it('has the same address with “and” as with “&”, and of two spellings that are used as often the one that is not all capitals is shown', () => {
    const more = some({ Ring: 6, Pendant: 6 })
    for (const of of [{ 'Ring & band': 2, 'Ring and bands': 1 }, { 'Ring & band': 1, 'Ring and band': 2 }] as Record<string, number>[]) expect(names([...more, ...some(of, {}, 50)])!.slice(2).map(([, slug, n]) => [slug, n])).toEqual([['ring-band', 3]])
    expect(names([...more, ...some({ ANKLET: 1, Anklet: 1, anklets: 1 }, {}, 50)])?.at(-1)?.[0]).toBe('Anklet')
  })
  it('has an address of its own also in Malayalam letters, and never that of another', () => {
    const more = some({ Ring: 6, Pendant: 6 }), slugs = names([...more, ...some({ മോതിരം: 1, മാല: 1, 'Ring & pendant': 1, 'Half/half': 1, Tikka: 1, Tikká: 1 }, {}, 50)])!.map(([, slug]) => slug as string)
    expect(new Set(slugs).size).toBe(8)
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    expect([slugs.includes('ring-pendant'), slugs.includes('half-half'), slugs.filter((s) => /^kind-[a-z0-9]{6,}$/.test(s)).length]).toEqual([true, true, 3])
    // The same address tomorrow, when other kinds stand beside it.
    expect(names([...more, ...some({ മാല: 1 }, {}, 50)])!.map(([, slug]) => slug as string).filter((s) => !slugs.includes(s))).toEqual([])
  })
})

describe('the kinds of the Boutique', () => {
  it('are there from twelve pieces on that can be had, when two kinds have three or more', () => {
    expect([some({ Ring: 6, Pendant: 5 }), some({ Ring: 6, Pendant: 6 }), some({ Ring: 40, Pendant: 2, Chain: 2 }), some({ Ring: 9, Pendant: 3 }), some({ '': 20 }), some({ Ring: 3, Chain: 3, '': 6 })].map((p) => Boolean(kindsAmong(p)))).toEqual([false, true, false, true, false, true])
    // A sold one cannot be had, and one that is made to order can.
    const ring = some({ Ring: 6 }), sold = (n: number) => some({ Pendant: n }, { sold: true }, 20), made = some({ Pendant: 6 }, { availability: 'made-to-order' }, 40)
    expect([[...ring, ...some({ Pendant: 5 }, {}, 10), ...sold(1)], [...ring, ...made], [...some({ Ring: 12 }), ...some({ Pendant: 2 }, {}, 20), ...some({ Pendant: 1 }, { sold: true }, 30)]].map((p) => Boolean(kindsAmong(p)))).toEqual([false, true, false])
  })
  it('hold the pieces that their list shows, a sold one as well, and may be found from three on', () => {
    const all = kindsAmong([...some({ Ring: 9, Pendant: 3, Chain: 2, Bangle: 1 }), ...some({ Ring: 1 }, { sold: true }, 90)])!
    expect(all.kinds.map((k) => [k.name, k.ids.length, k.listed])).toEqual([['Rings', 10, true], ['Pendants', 3, true], ['Bangles', 1, false], ['Chains', 2, false]])
    expect(all.total).toBe(16)
  })
  it('have a list of what can be taken home, when some can and others are made to order', () => {
    const ring = some({ Ring: 9, Pendant: 3 }), made = some({ Ring: 3 }, { availability: 'made-to-order' }, 20), sold = some({ Ring: 1 }, { sold: true }, 30)
    expect([ring, [...ring, ...made, ...sold], some({ Ring: 9, Pendant: 3 }, { availability: 'made-to-order' })].map((p) => kindsAmong(p)?.ready?.ids.length ?? null)).toEqual([null, 12, null])
  })
  it('and the list of what can be taken home is not told to search engines when it is that of one kind once more', () => {
    const ready = (pieces: KindPiece[]) => { const r = kindsAmong(pieces)!.ready!; return [r.ids.length, r.listed] }, made = some({ Pendant: 9 }, { availability: 'made-to-order' }, 20)
    expect([ready([...some({ Ring: 4 }), ...made]), ready([...some({ Ring: 4, Chain: 1 }), ...made]), ready([...some({ Ring: 4 }), ...some({ Ring: 1 }, { sold: true }, 60), ...made])]).toEqual([[4, false], [5, true], [4, true]])
  })
  it('carry the words that the house has written for them, by whichever word it has named them', () => {
    const words = [{ kind: ' ring', name: 'Rings for every day', text: 'Two sentences. Of the house.', seoTitle: 'T', seoDescription: 'D' }, { kind: 'Tiara', name: 'None is there' }, { kind: null, name: 'x' }]
    const [rings, pendants] = kindsAmong(some({ Ring: 9, Pendant: 3 }), words)!.kinds
    expect([rings.name, rings.slug, rings.words?.text, pendants.name, pendants.words]).toEqual(['Rings for every day', 'rings', 'Two sentences. Of the house.', 'Pendants', undefined])
    // Within a sentence a known name is small, and another stands as it was written.
    expect([rings.all, pendants.all]).toEqual(['Rings for every day: all 9', 'All 3 pendants'])
  })
  it('are found from a piece', () => {
    const all = kindsAmong(some({ Ring: 9, Pendant: 3 }))
    expect([kindOfPiece(all, { category: 'rings' })?.slug, kindOfPiece(all, { category: 'Chain' }), kindOfPiece(all, { category: null }), kindOfPiece(null, { category: 'Ring' })]).toEqual(['rings', undefined, undefined, undefined])
  })
})
