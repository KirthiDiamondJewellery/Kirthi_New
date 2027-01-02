/**
 * The few other websites of which a page may show something, each only after a tap: films on YouTube and Vimeo, and the
 * maps of Google. next.config.ts lets exactly these into a frame, and nothing else.
 * `page` is where the thing stands over there, for a link, and `player` what the frame loads.
 */
export type There = { of: 'YouTube' | 'Vimeo' | 'Google'; page: string; player: string }

/** The address in what was pasted: alone, or within the HTML that each of these websites gives to embed a thing. A telephone sometimes copies signs along with it that nobody sees. */
const pasted = (typed: string | null | undefined) => {
  const raw = (typed ?? '').replace(/\p{Cf}/gu, '').trim()
  return (/<iframe\b[^>]*?\ssrc\s*=\s*(["'])(.*?)\1/i.exec(raw)?.[2] ?? raw).trim().replace(/&#0*39;|&#x0*27;|&apos;/gi, "'").replaceAll('&amp;', '&')
}
const webAddress = (typed: string | null | undefined) => {
  const raw = pasted(typed)
  if (!raw || /\s/.test(raw)) return null
  const url = URL.canParse(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`) ? new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`) : null
  return url && /^https?:$/.test(url.protocol) && !url.username && !url.port ? url : null
}
/** “90”, “90s” or “1h2m3s”, as YouTube writes the moment at which a film is to begin. */
const seconds = (t: string | null) => { const m = /^(?:(\d{1,3})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s?)?$/.exec(t ?? ''); return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0 }
/** Where the name of a film stands in an address, these two are a playlist and a broadcast. Without the rest of the address the player shows nothing. */
const NO_FILM = ['videoseries', 'live_stream']

/** A film on YouTube or Vimeo, from any of the addresses under which it can be found there. YouTube's player is the one that sets no cookie before the film runs, and Vimeo's is asked to count nobody. */
export function filmThere(typed: string | null | undefined): There | null {
  const url = webAddress(typed)
  if (!url) return null
  const host = url.hostname.replace(/^(www|m|music)\./, ''), path = url.pathname
  if (['youtu.be', 'youtube.com', 'youtube-nocookie.com'].includes(host)) {
    const id = host === 'youtu.be' ? path.slice(1).replace(/\/$/, '') : path.replace(/\/$/, '') === '/watch' ? url.searchParams.get('v') : /^\/(?:shorts|live|embed|v)\/([^/]+)\/?$/.exec(path)?.[1]
    if (!id || !/^[\w-]{11}$/.test(id) || NO_FILM.includes(id)) return null
    const from = seconds(url.searchParams.get('t') ?? url.searchParams.get('start'))
    return { of: 'YouTube', page: `https://www.youtube.com/watch?v=${id}${from ? `&t=${from}s` : ''}`, player: `https://www.youtube-nocookie.com/embed/${id}${from ? `?start=${from}` : ''}` }
  }
  const m = host === 'vimeo.com' ? /^\/(?:(?:channels\/[\w-]+|groups\/[\w-]+\/videos|(?:album|showcase)\/\d+\/video|manage\/videos)\/)?(\d{5,})(?:\/([\da-f]{6,}))?\/?$/i.exec(path) : host === 'player.vimeo.com' ? /^\/video\/(\d{5,})\/?$/.exec(path) : null
  if (!m) return null
  // A film that is not listed has a second part in its address, and is found only with it.
  const key = m[2] ?? (/^[\da-f]{6,}$/i.test(url.searchParams.get('h') ?? '') ? url.searchParams.get('h') : null)
  return { of: 'Vimeo', page: `https://vimeo.com/${m[1]}${key ? `/${key}` : ''}`, player: `https://player.vimeo.com/video/${m[1]}?${key ? `h=${key}&` : ''}dnt=1` }
}

/** The map that Google gives under Share, Embed a map: a piece of HTML, or only the address in it. */
export function mapThere(typed: string | null | undefined): There | null {
  // The name of a place stands in it, and may have an apostrophe or brackets.
  const address = pasted(typed), pb = /^https:\/\/www\.google\.com\/maps\/embed\?pb=([\w!.%:*~+'()-]+)$/.exec(address)?.[1]
  if (!pb) return null
  const [, across, up] = /!2d(-?\d+(?:\.\d+)?)!3d(-?\d+(?:\.\d+)?)/.exec(pb) ?? []
  return { of: 'Google', player: address, page: up ? `https://www.google.com/maps/search/?api=1&query=${up}%2C${across}` : address }
}

/** What may stand in a frame at all: what the section “Embed” takes. */
export const embedThere = (typed: string | null | undefined) => filmThere(typed) ?? mapThere(typed)

/** What is kept in the box: the one address of the film, or of the map, however it was typed. What is none comes back as it was, to be refused. */
const kept = (typed: unknown, there: There | null, as: 'page' | 'player') => (typeof typed === 'string' && typed.trim() ? (there?.[as] ?? typed) : null)
export const tidyFilm = (typed: unknown) => kept(typed, filmThere(typed as string), 'page')
export const tidyMap = (typed: unknown) => kept(typed, mapThere(typed as string), 'player')
export const tidyEmbed = (typed: unknown) => tidyFilm(typed) === typed ? tidyMap(typed) : tidyFilm(typed)

const empty = (v: string | null | undefined) => !v?.trim()
export const filmProblem = (v: string | null | undefined): true | string => empty(v) || Boolean(filmThere(v)) || 'This is no film on YouTube or Vimeo. Open the film there, press Share, and paste the address here. It looks like https://youtu.be/… or https://vimeo.com/….'
export const mapProblem = (v: string | null | undefined): true | string => empty(v) || Boolean(mapThere(v)) || 'This is no map to be shown on a page. On Google Maps, open the boutique, then Share, Embed a map, Copy HTML, and paste it here.'
export const embedProblem = (v: string | null | undefined): true | string => empty(v) || Boolean(embedThere(v)) || 'Only three things can be shown here: a film on YouTube, a film on Vimeo, and a map of Google. Of a film, paste the address you get under Share. Of a map, press Share, Embed a map, Copy HTML, and paste that.'

/** The tap is the visitor's yes, so the film begins. The address that search engines hear says nothing of that. */
export const begun = ({ of, player }: There) => (of === 'Google' ? player : `${player}${player.includes('?') ? '&' : '?'}autoplay=1${of === 'YouTube' ? '&playsinline=1' : ''}`)
/** Said beneath it, before the tap and after it. */
export const KNOWS: Record<There['of'], string> = {
  YouTube: 'The film is on YouTube. Once you play it, YouTube knows that you were here.',
  Vimeo: 'The film is on Vimeo. Once you play it, Vimeo knows that you were here.',
  Google: 'The map is from Google. Once you open it, Google knows that you were here.',
}
