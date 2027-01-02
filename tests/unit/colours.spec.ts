import fs from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it, vi } from 'vitest'
import manifest from '@/app/manifest'

// The names come from the admin, and there is no database here.
vi.mock('@/lib/cms', () => ({ settings: async () => ({ name: 'A house' }) }))

const read = (file: string) => fs.readFileSync(file, 'utf8')
/** A colour as the stylesheet has it. Where it is set more than once, the last one counts. */
const colour = (name: string) => [...read('src/app/(frontend)/styles.css').matchAll(new RegExp(`--${name}: (#[0-9a-f]{6})`, 'g'))].at(-1)![1]

// The browser's own bar, the icons, the admin and the page for a total failure cannot read the stylesheet. They kept the colours of an earlier version.
describe('the colours of the site', () => {
  const plate = colour('plate')
  it('are those of the browser’s bar and of the site saved to a home screen', async () => {
    expect(read('src/app/(frontend)/layout.tsx')).toContain(`themeColor: '${plate}'`)
    expect(await manifest()).toMatchObject({ background_color: plate, theme_color: plate })
  })
  it('are those of the admin and of the page for a total failure', () => {
    const [admin, failure] = [read('src/app/(payload)/custom.scss'), read('src/lib/bareStyle.ts')]
    for (const c of [colour('paper'), plate]) expect(admin).toContain(`--theme-bg: ${c}`)
    for (const rule of [`background:${colour('card')}`, `background:${plate}`]) expect(failure).toContain(rule)
    expect(read('src/app/global-error.tsx')).toContain('<style>{BARE}</style>')
  })
  it('are those of the card that stands for a page without a picture', () => {
    const card = read('src/app/(frontend)/share.png/route.tsx')
    expect(card).toContain(`background: '${plate}', color: '#edf1f2'`)
    expect(read('src/app/(frontend)/styles.css')).toContain('--plate); --behind: #26333c; --ink: #edf1f2;')
    // Its line is the fine gold one that runs along the top of every page.
    for (const file of [card, read('src/app/(frontend)/styles.css')]) expect(file).toMatch(/height: 2(px)?[;,] background: '?#c9a55f/)
  })
  it('lie behind the logo in every icon', async () => {
    const ico = fs.readFileSync('src/app/favicon.ico')
    const icons = [...['src/app/icon.png', 'src/app/apple-icon.png', 'public/icon-192.png', 'public/icon-maskable-512.png'].map((f) => fs.readFileSync(f)), ...Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico.subarray(ico.readUInt32LE(18 + 16 * i)))]
    expect(icons).toHaveLength(8)
    for (const icon of icons) expect((await sharp(icon).raw().toBuffer()).toString('hex', 0, 3)).toBe(plate.slice(1))
  })
})
