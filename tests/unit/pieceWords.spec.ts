import { describe, expect, it } from 'vitest'
import { caratsInWords, factsInWords, metalInWords, reportInWords, reportsIn, stoneInWords } from '@/lib/pieceWords'
import { isDiamond } from '@/lib/pricing'

/** A piece in the words of its page, whatever way of writing the house has. */
describe('the metal', () => {
  const says = (metal: string | null, goldPurity: string | null = null, goldWeight: number | null = 4) => metalInWords({ metal, goldPurity, goldWeight } as never)
  it('names its purity once, in the words of the site', () => {
    for (const [metal, purity, words] of [
      ['Yellow gold', '22kt', 'Yellow gold, 22 carat (916)'], ['22k gold', '22kt', 'Gold, 22 carat (916)'], ['Yellow gold 22K', '22kt', 'Yellow gold, 22 carat (916)'], ['916 gold', '22kt', 'Gold, 22 carat (916)'],
      ['22KT/916 yellow gold', '22kt', 'Yellow gold, 22 carat (916)'], ['yellow gold, 22 carat (916)', '22kt', 'Yellow gold, 22 carat (916)'], ['Yellow gold (18 kt)', '18kt', 'Yellow gold, 18 carat (750)'], ['White gold and platinum', '18kt', 'White gold and platinum, 18 carat (750)'],
      ['22 carat', '22kt', '22 carat (916)'], [null, '22kt', '22 carat (916)'],
    ] as const) expect([metal, says(metal, purity)]).toEqual([metal, words])
  })
  it('that names two purities, or another than the box beside it, stays as it is written', () => {
    expect([says('18 and 22 carat gold', '22kt'), says('18k gold', '22kt')]).toEqual(['18 and 22 carat gold', '18k gold, 22 carat (916)'])
  })
  it('has a purity only when somebody has meant it: beside a weight, or when it is not the one that the admin has chosen beforehand', () => {
    expect([says('Yellow gold', '22kt', null), says('Yellow gold', '18kt', null), says('Platinum', '18kt', null), says('Platinum', 'none', null), says(null, '18kt', null)]).toEqual(['Yellow gold, 22 carat (916)', 'Yellow gold', 'Platinum', 'Platinum', ''])
    // “18k gold” says it by itself, also while nobody knows the weight.
    expect(says('18k gold', '18kt', null)).toBe('18k gold')
  })
})

describe('a stone', () => {
  it('is written in small letters, with the names of places and of cuts as they are', () => {
    for (const [stone, words] of [
      [{ shape: 'Round brilliant', type: 'Diamond' }, 'Round brilliant diamond'], [{ count: 22, shape: 'Round brilliant', type: 'DIAMOND' }, '22 × round brilliant diamond'], [{ count: 24, shape: 'Oval', type: 'Ruby' }, '24 × oval ruby'],
      [{ count: 1, shape: null, type: 'diamond' }, 'Diamond'], [{ count: 2, shape: 'Drop', type: 'South Sea pearl' }, '2 × drop South Sea pearl'], [{ count: 46, shape: null, type: 'POLKI' }, '46 × Polki'], [{ shape: 'Asscher', type: 'Diamond' }, 'Asscher diamond'],
      [{ count: 148, shape: 'Round', type: 'Black Beads' }, '148 × round black beads'], [{ shape: 'Emerald cut', type: 'Colombian Emerald' }, 'Emerald cut Colombian emerald'], [{ count: 3, shape: 'Pear Shape', type: 'CVD Diamond' }, '3 × pear shape CVD diamond'],
      // The nine stones of a Navaratna.
      ...['Red Coral', 'Yellow Sapphire', 'Hessonite', 'Cat’s Eye', "CAT'S EYE"].map((type) => [{ shape: 'Oval', type }, `Oval ${type.toLowerCase()}`] as const),
    ] as const) expect(stoneInWords(stone as never)).toBe(words)
  })
  it('has its facts one after another, each with a capital, whoever typed them', () => {
    const says = (s: object) => factsInWords(s as never)
    expect(says({ treatment: 'heated', colour: 'F', clarity: 'VS1', cut: 'Excellent', setting: 'prong' })).toBe('Heated, Colour F, Clarity VS1, Cut Excellent, Prong setting')
    expect([says({ treatment: 'OILED', colour: null }), says({})]).toEqual(['Oiled', ''])
    // The box is called “Setting”, so many write the word once more.
    expect(['Four-claw', 'Four-claw setting', 'BEZEL SETTING', 'channel set', 'pave', 'kundan', 'Setting', ' '].map((setting) => says({ setting }))).toEqual(['Four-claw setting', 'Four-claw setting', 'Bezel setting', 'Channel setting', 'Pavé setting', 'Kundan setting', '', ''])
    // “Treatment, if any”: whoever writes that there is none has nothing to say to a visitor.
    expect(['None', 'no', 'nil', 'No heat', null].map((treatment) => says({ treatment }))).toEqual(['', '', '', 'No heat', ''])
    // Two ways of working on a diamond are known by their letters only.
    expect(['HPHT', 'hpht', 'HPHT TREATED', 'CVD, as grown', 'DYED'].map((treatment) => says({ treatment }))).toEqual(['HPHT', 'HPHT', 'HPHT treated', 'CVD, as grown', 'Dyed'])
  })
  it('is weighed in hundredths of a carat, as on every tag, or finer', () => {
    expect([0.5, 1, 0.1, 1.01, 0.025, 22, 0.333].map(caratsInWords)).toEqual(['0.50 ct', '1.00 ct', '0.10 ct', '1.01 ct', '0.025 ct', '22.00 ct', '0.333 ct'])
  })
  it('is a diamond also when it is Polki', () => {
    expect(['Diamonds', 'POLKI', 'Uncut polkis', 'Ruby', 'Kundan', null].map(isDiamond)).toEqual([true, true, true, false, false, false])
  })
})

describe('a report', () => {
  const says = (certificateLab: string | null, certificateNumber: string | null) => reportInWords({ certificateLab, certificateNumber } as never)
  it('stands with its laboratory, once', () => {
    expect([says('GIA', '2141438171'), says('GIA', 'GIA 2141438171'), says('IGI', 'IGI-LG614318888'), says('GIA', null), says(null, '2141438171'), says('Other', 'SGL 204417'), says('Other', null)])
      .toEqual(['GIA report 2141438171', 'GIA report 2141438171', 'IGI report LG614318888', 'GIA report', 'Report 2141438171', 'Report SGL 204417', 'Grading report'])
  })
  it('that is one of several is one of several', () => {
    expect([says('GIA', '2216549871, 2216549872, 2216549873'), says('IGI', '612345678 / 612345679'), says('Other', 'SGL 204417; HRD 7700123')]).toEqual(['GIA reports 2216549871, 2216549872 and 2216549873', 'IGI reports 612345678 and 612345679', 'Reports SGL 204417 and HRD 7700123'])
  })
  it('is told apart from the next one only where both are numbers', () => {
    for (const [written, ...parts] of [['2216549871\n2216549872', '2216549871', '2216549872'], ['LG614318888 & LG614318889', 'LG614318888', 'LG614318889'], ['KDL 7 / A', 'KDL 7 / A'], ['Kirthi and Sons 44', 'Kirthi and Sons 44'], ['2216549871/72', '2216549871/72'], [' ', ...[]], ['', ...[]]]) expect([written, reportsIn(written)]).toEqual([written, parts])
    expect(reportsIn(null)).toEqual([])
  })
})
