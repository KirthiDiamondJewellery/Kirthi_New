import type { FilmInfo } from './structuredData'

type Fields = Record<string, unknown>
const said = (...values: unknown[]) => values.find((v): v is string => typeof v === 'string' && v.trim() !== '')

/**
 * Every film shown in these parts of a page that has a poster frame, once each, described for search engines.
 * Hidden blocks are left out, and so is whatever belongs to another entry that the page only links to.
 */
export function filmsIn(parts: unknown, page: { title: string; createdAt: string }): FilmInfo[] {
  const films = new Map<string, FilmInfo>()
  const add = (film: Fields, poster: unknown, words?: string) => {
    const contentUrl = said(film.url), thumbnail = said((poster as Fields | null)?.url)
    if (!contentUrl || !thumbnail || films.has(contentUrl)) return
    const name = said(words, film.title, film.caption, film.alt, page.title)!
    films.set(contentUrl, { name, description: said(film.alt, film.caption, name)!, thumbnail, uploaded: said(film.createdAt, page.createdAt)!, contentUrl })
  }
  const look = (value: unknown, words?: string) => {
    if (Array.isArray(value)) return value.forEach((v) => look(v, words))
    if (!value || typeof value !== 'object') return
    const part = value as Fields
    if (typeof part.mimeType === 'string') { if (part.mimeType.startsWith('video/')) add(part, part.poster, words); return }
    // Rows and blocks have a text id; another entry has a number.
    if (part.hidden || part.root || typeof part.id === 'number') return
    const own = said(part.caption, part.title, part.heading, part.name)
    if (part.blockType === 'film') { const film = (part.film ?? { url: part.streamUrl }) as Fields; return add(film, part.poster ?? film.poster, own) }
    Object.values(part).forEach((v) => look(v, own))
  }
  look(parts)
  return [...films.values()]
}
