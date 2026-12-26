import type { Endpoint, Where } from 'payload'
import { openFiles } from '@/access'

const TIME = /^(?:(\d+):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/
const seconds = (time: string) => { const t = TIME.exec(time); return t && Number(t[1] ?? 0) * 3600 + Number(t[2]) * 60 + Number(t[3]) + Number(t[4]) / 1000 }
/** As browsers want a time: with a point, and with two figures for the hour. */
const written = (time: string) => time.replace(',', '.').replace(/^\d:/, '0$&')
/** The arrow between two times. A telephone makes one sign of the two dashes, and the admin draws all three as one, so it is also typed like that. */
const ARROW = /[-–—]{1,3}>|→/

/**
 * What is said in a film, as a film programme or a transcriber saves it: WebVTT, or SubRip (.srt), which is nearly the same.
 * A browser shows WebVTT only, and shows nothing at all when the first line or a time is wrong, without a word to anybody.
 * So everything is read here first, and what is wrong is said with the number of its line.
 */
export function captions(text: string): { words: string; problem?: undefined } | { problem: string; words?: undefined } {
  const lines = text.replace(/^\uFEFF/, '').trimEnd().split(/\r*\n|\r/)
  let shown = 0
  if (text.includes('\uFFFD')) return { problem: 'Some letters of these captions cannot be read. Save the file as UTF-8, then choose it again.' }
  for (const [i, line] of lines.entries()) {
    const [from, to, ...more] = line.replace(ARROW, ' ').trim().split(/\s+/), begins = seconds(from), ends = seconds(to ?? '')
    if (begins === null && !line.includes('-->')) continue
    if (begins === null || ends === null) return { problem: `Line ${i + 1} of the captions should have two times, such as 00:01.000 --> 00:04.000. It says “${line.trim().slice(0, 60)}”.` }
    if (ends <= begins) return { problem: `Line ${i + 1} of the captions: the words end before they begin.` }
    lines[i] = [`${written(from)} --> ${written(to)}`, ...more].join(' ')
    if (lines[i + 1]?.trim()) shown++
  }
  if (!shown) return { problem: 'These are not captions. Before each group of words a line says when it appears and when it goes, such as 00:01.000 --> 00:04.000. Choose a .vtt or .srt file.' }
  // A browser leaves out what stands between two empty lines and has no time.
  const lost = lines.findIndex((line, i) => {
    if (lines[i - 1] || /^(WEBVTT|NOTE|STYLE|REGION)\b/.test(line)) return false
    const group = lines.slice(i, lines.indexOf('', i) + 1 || undefined)
    return /[^\d\s]/.test(group.join('')) && !group.some((l) => l.includes('-->'))
  })
  if (lost >= 0) return { problem: `Line ${lost + 1} of the captions: these words have no time, so nobody would see them. Take out the empty line above them, or the words themselves.` }
  const words = lines.join('\n').trimStart() + '\n'
  return { words: /^WEBVTT\s/.test(words) ? words : `WEBVTT\n\n${words}` }
}

/** Where a browser asks for them. Whoever may see the film may read its words, and keep them as long as the film itself. */
export const captionsDoor: Endpoint = { path: '/captions/:film', method: 'get', handler: async (req) => {
  const id = String(req.routeParams?.film)
  const wordsOf = async (rule: Where) => /^\d{1,9}$/.test(id) ? (await req.payload.find({ collection: 'media', where: { and: [{ id: { equals: id } }, rule] }, select: { captions: true }, depth: 0, limit: 1, pagination: false, overrideAccess: true, req })).docs[0]?.captions : null
  const open = await wordsOf(openFiles()), words = open || (req.user ? await wordsOf({}) : null)
  return new Response(words || null, { status: words ? 200 : 404, headers: { 'Content-Type': 'text/vtt; charset=utf-8', 'Cache-Control': open ? 'public, max-age=14400' : 'private, no-store' } })
} }
