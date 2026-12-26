import fs from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

/* What stands in for the typefaces until they have come must be as wide and as high as they are, or the lines break anew and the page jumps. */
type Face = { unitsPerEm: number; ascent: number; descent: number; layout: (words: string) => { advanceWidth: number } }
const { default: read } = createRequire(import.meta.url)('next/dist/compiled/@next/font/dist/fontkit') as { default: (file: Buffer) => Face }
const face = (file: string) => read(fs.readFileSync(`src/fonts/${file}.woff2`))
const WORDS = 'A ring for one stone is drawn around that stone, cast in gold, set by hand and polished. It takes about two weeks. Each of the four claws is cut for this one stone, and the band is flat on the inside, so that it does not turn on the finger. Come to one of our boutiques in Kochi or Calicut and look at a few stones side by side. We tell you what each one costs, what its certificate says, and how the price follows the rate of gold on that day. When you have chosen, we make a drawing, and you see it before anything is cast. A piece can be made larger or smaller later, cleaned, and set anew. Bring what you have at home as well: an old chain, a pair of bangles, a stone without a setting.'
/** How wide these words are in the faces that phones and computers have, in em, measured from the files of those faces. */
const WIDTH = { 'Arial': 299.6, 'Roboto': 298.1, 'Times New Roman': 270.6, 'Times New Roman Italic': 271.6, 'Noto Serif': 319.9, 'Noto Serif Italic': 311.8 }
const css = fs.readFileSync('src/app/(frontend)/styles.css', 'utf8'), layout = fs.readFileSync('src/app/(frontend)/layout.tsx', 'utf8')
const rules = [...css.matchAll(/@font-face \{([^}]*StandIn[^}]*)\}/g)].map((m) => m[1]), number = (rule: string, name: string) => Number(rule.match(new RegExp(`${name}: ([\\d.]+)%`))?.[1])

describe('what stands in for the typefaces until they have come', () => {
  it.each(Object.entries(WIDTH))('%s is drawn as wide and as high as the typeface it stands for', (local, width) => {
    const italic = local.endsWith('Italic'), ours = face(/Arial|Roboto/.test(local) ? 'instrument-sans-latin-wght-normal' : `newsreader-latin-400-${italic ? 'italic' : 'normal'}`)
    const rule = rules.find((r) => r.includes(`local("${local}")`)) ?? '', size = (ours.layout(WORDS).advanceWidth / ours.unitsPerEm / width) * 100
    expect(Math.abs(number(rule, 'size-adjust') - size), `size-adjust should be ${size.toFixed(1)}%`).toBeLessThan(0.4)
    expect(Math.abs(number(rule, 'ascent-override') - (ours.ascent / ours.unitsPerEm / number(rule, 'size-adjust')) * 10000), 'ascent-override').toBeLessThan(0.2)
    expect(Math.abs(number(rule, 'descent-override') + (ours.descent / ours.unitsPerEm / number(rule, 'size-adjust')) * 10000), 'descent-override').toBeLessThan(0.2)
    expect(rule.includes('font-style: italic')).toBe(italic)
  })
  it('comes first when a typeface is not there', () => {
    expect(layout).toContain("fallback: ['StandInSerif', 'StandInSerifAndroid',")
    expect(layout).toContain("fallback: ['StandInSans',")
  })
})
