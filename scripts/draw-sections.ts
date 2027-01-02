import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/**
 * Draws the small pictures in the window where a section is chosen (public/admin/section-*.svg). Somebody sees there what
 * “Image pair” is before choosing it. They are plain lines on a ground of their own, so they read on the light and on the
 * dark admin. After a new section: give it a drawing here, a group in src/blocks/window.ts, and run pnpm tsx scripts/draw-sections.ts
 */
const INK = '#18222a', SOFT = '#a9b7bd', FIELD = '#cfd9dd', GOLD = '#9a6f2f', PAPER = '#f4f7f8'

const at = (d: string, stroke = INK, width = 2) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const box = (x: number, y: number, w: number, h: number, fill = FIELD, round = 3) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${round}" fill="${fill}"/>`
const frame = (x: number, y: number, w: number, h: number, round = 3, stroke = INK) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${round}" fill="none" stroke="${stroke}" stroke-width="2"/>`
const dot = (x: number, y: number, r: number, fill = GOLD) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
/** Lines of running text, the last one shorter. */
const lines = (x: number, y: number, w: number, n: number, gap = 9) => Array.from({ length: n }, (_, i) => at(`M${x} ${y + i * gap}h${i === n - 1 && n > 1 ? Math.round(w * 0.6) : w}`, SOFT)).join('')
const title = (x: number, y: number, w: number) => at(`M${x} ${y}h${w}`, INK, 4)
/** A photograph: a field with a hill and a light. */
const photo = (x: number, y: number, w: number, h: number) => box(x, y, w, h) + at(`M${x + w * 0.12} ${y + h * 0.82}l${w * 0.26} ${-h * 0.34}l${w * 0.18} ${h * 0.18}l${w * 0.14} ${-h * 0.12}l${w * 0.18} ${h * 0.28}`) + dot(x + w * 0.72, y + h * 0.28, Math.min(w, h) * 0.08)
const play = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${PAPER}" stroke="${INK}" stroke-width="2"/>` + `<path d="M${x - r * 0.3} ${y - r * 0.45}v${r * 0.9}l${r * 0.8} ${-r * 0.45}z" fill="${GOLD}"/>`
const button = (x: number, y: number, w: number) => box(x, y, w, 16, INK, 8) + at(`M${x + 12} ${y + 8}h${w - 24}`, PAPER)
const head = (x: number, y: number, r: number) => dot(x, y, r, FIELD) + `<circle cx="${x}" cy="${y - r * 0.2}" r="${r * 0.34}" fill="none" stroke="${INK}" stroke-width="2"/>` + at(`M${x - r * 0.6} ${y + r * 0.72}q${r * 0.6} ${-r * 0.8} ${r * 1.2} 0`)
const gem = (x: number, y: number, s: number) => at(`M${x - s} ${y}l${s * 0.5} ${-s * 0.6}h${s}l${s * 0.5} ${s * 0.6}l${-s} ${s * 1.1}zM${x - s} ${y}h${s * 2}`, GOLD)
const three = (each: (x: number, i: number) => string) => [20, 70, 120].map(each).join('')

export const drawings: Record<string, string> = {
  hero: photo(20, 16, 140, 88) + box(32, 62, 76, 32, PAPER) + title(40, 72, 50) + at('M40 84h38', SOFT),
  richText: title(36, 26, 60) + lines(36, 44, 108, 3) + lines(36, 78, 108, 3),
  image: photo(36, 20, 108, 80),
  imagePair: photo(20, 24, 66, 72) + photo(94, 24, 66, 72),
  gallery: [20, 69, 118].flatMap((x) => [18, 63].map((y) => photo(x, y, 42, 38))).join(''),
  film: box(28, 20, 124, 80) + play(90, 60, 17),
  imageText: photo(20, 26, 66, 68) + title(98, 36, 44) + lines(98, 54, 62, 5),
  pullQuote: at('M48 30q-10 4 -10 16h10zM64 30q-10 4 -10 16h10z', GOLD) + at('M36 64h108M36 78h108M36 92h60', INK, 3),
  scrollSequence: photo(20, 18, 70, 84) + [26, 54, 82].map((y, i) => `<circle cx="108" cy="${y}" r="6" fill="${i === 1 ? GOLD : PAPER}" stroke="${i === 1 ? GOLD : SOFT}" stroke-width="2"/>` + at(`M122 ${y - 3}h38M122 ${y + 6}h24`, i === 1 ? INK : SOFT)).join('') + at('M108 34v12M108 62v12', SOFT),
  processSteps: three((x, i) => dot(x + 20, 30, 9, i ? FIELD : GOLD) + at(`M${x} 54h40`, INK, 3) + lines(x, 68, 40, 3)) + at('M52 30h26M102 30h26', SOFT),
  beforeAfter: box(20, 24, 66, 72, PAPER) + frame(20, 24, 66, 72, 3, SOFT) + gem(53, 54, 16) + photo(94, 24, 66, 72) + at('M84 60h12M92 55l5 5l-5 5', GOLD),
  certificate: frame(46, 16, 88, 88) + title(58, 32, 40) + lines(58, 48, 64, 3) + `<circle cx="112" cy="86" r="9" fill="none" stroke="${GOLD}" stroke-width="2"/>` + at('M107 86l4 4l6 -8', GOLD),
  specTable: [26, 48, 70, 92].map((y) => at(`M30 ${y}h34`, SOFT) + at(`M92 ${y}h${y % 4 ? 46 : 32}`, INK, 3) + at(`M30 ${y + 11}h120`, FIELD)).join(''),
  comparisonTable: box(20, 20, 140, 18) + frame(20, 20, 140, 80) + at('M66 20v80M113 20v80M20 38h140M20 69h140', INK, 1.5) + at('M28 54h28M28 85h28M76 29h26M123 29h26', SOFT) + [[89, 54], [136, 85]].map(([x, y]) => dot(x, y, 4)).join(''),
  pieceSelection: three((x) => box(x, 22, 40, 50) + gem(x + 20, 44, 11) + at(`M${x} 84h30`, INK, 3) + at(`M${x} 94h20`, SOFT)),
  journalSelection: three((x) => photo(x, 22, 40, 30) + at(`M${x} 64h38M${x} 73h26`, INK, 3) + lines(x, 86, 40, 2)),
  bridalSelection: [20, 94].map((x) => photo(x, 18, 66, 62) + at(`M${x} 92h44`, INK, 3) + at(`M${x} 102h28`, SOFT)).join('') + `<circle cx="146" cy="97" r="6" fill="none" stroke="${GOLD}" stroke-width="2"/><circle cx="154" cy="97" r="6" fill="none" stroke="${GOLD}" stroke-width="2"/>`,
  commissionSelection: [20, 94].map((x) => box(x, 18, 66, 62, PAPER) + frame(x, 18, 66, 62, 3, SOFT) + gem(x + 33, 44, 15) + at(`M${x} 92h44`, INK, 3) + at(`M${x} 102h28`, SOFT)).join(''),
  testimonial: at('M28 26h124v56h-84l-14 14v-14h-26z') + at('M44 44h92M44 56h92M44 68h48', SOFT) + dot(128, 68, 4),
  faqGroup: [22, 46, 70, 94].map((y, i) => at(`M28 ${y}h${[84, 66, 92, 58][i]}`, INK, 3) + at(`M144 ${y}h10${i ? `M149 ${y - 5}v10` : ''}`, GOLD) + (i < 3 ? at(`M28 ${y + 12}h126`, FIELD) : '')).join(''),
  people: three((x) => head(x + 20, 42, 20) + at(`M${x + 4} 78h32`, INK, 3) + at(`M${x + 8} 90h24`, SOFT)),
  timeline: at('M52 16v88', SOFT) + [28, 60, 92].map((y, i) => dot(52, y, 5, i ? INK : GOLD) + at(`M26 ${y}h14`, INK, 3) + at(`M68 ${y - 4}h74M68 ${y + 6}h48`, SOFT)).join(''),
  techniques: photo(20, 22, 52, 34) + title(84, 30, 40) + lines(84, 44, 74, 2) + photo(20, 66, 52, 34) + title(84, 74, 40) + lines(84, 88, 74, 2),
  boutiqueCard: frame(24, 18, 132, 84, 6) + at('M40 44h40l-4 -14h-32zM44 44v26h32v-26M56 70v-14h8v14') + title(94, 36, 44) + lines(94, 52, 48, 2) + button(94, 76, 48),
  map: box(20, 18, 140, 84) + at('M20 74l44 -18l40 22l56 -30M70 18l16 84M128 18l-18 84', PAPER, 5) + `<path d="M90 76c-14 -18 -16 -22 -16 -29a16 16 0 0 1 32 0c0 7 -2 11 -16 29z" fill="${INK}"/>` + dot(90, 46, 6),
  callToAction: title(50, 34, 80) + at('M40 52h100M56 62h68', SOFT) + button(56, 78, 68),
  enquiryForm: [24, 48].map((y) => frame(36, y, 108, 16, 4, SOFT) + at(`M44 ${y + 8}h${y === 24 ? 36 : 50}`, SOFT)).join('') + button(36, 78, 60) + at('M108 86h36', SOFT),
  facts: `<circle cx="52" cy="52" r="24" fill="none" stroke="${INK}" stroke-width="2"/>` + at('M52 38v14l10 7', GOLD) + title(92, 36, 44) + at('M92 52h62M92 64h62M92 76h40', SOFT) + at('M28 96h48', SOFT),
  embed: frame(24, 20, 132, 80, 5) + at('M24 36h132') + [34, 42, 50].map((x) => dot(x, 28, 2, SOFT)).join('') + at('M78 54l-14 14l14 14M102 54l14 14l-14 14', GOLD, 3),
  spacer: at('M30 24h120M30 96h120', SOFT) + at('M90 36v48M84 42l6 -6l6 6M84 78l6 6l6 -6', GOLD),
  divider: lines(36, 26, 108, 2) + at('M24 60h132', GOLD) + lines(36, 86, 108, 2),
}

export const sheet = (drawing: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120" width="180" height="120">${box(0, 0, 180, 120, PAPER, 0)}${drawing}</svg>\n`

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  mkdirSync('public/admin', { recursive: true })
  for (const [slug, drawing] of Object.entries(drawings)) writeFileSync(`public/admin/section-${slug}.svg`, sheet(drawing))
}
