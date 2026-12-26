import type { Page } from '@playwright/test'

/**
 * What a person can read on the page as it stands.
 *   cut     words that run out of the page, or out of the box they stand in. The site never scrolls sideways, because
 *           whatever is too wide is cut off; so this, and not a scroll bar, is how something too wide shows.
 *   faded   words that take up their place but cannot be seen, as when an effect that should bring them in never ran
 *   seen    how many characters of the page itself can be read, without its header and footer
 *   heading whether the main heading is among them
 */
export const reading = (page: Page) => page.evaluate(() => {
  // No named function in here: the runner would wrap it in a helper that does not exist in the page.
  const cut: string[] = [], faded: string[] = []
  let seen = 0, heading = false
  // A phone answers something too wide by showing the whole page smaller, so its own width is asked for, not the width it shows.
  const screen = document.documentElement.clientWidth
  if (innerWidth > screen + 20) cut.push(`something is ${innerWidth} wide, so a phone of ${screen} shows the whole page smaller`)
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const words = (node.textContent ?? '').trim(), holder = node.parentElement
    if (!words || !holder || holder.closest('script, style, noscript, select, textarea, [aria-hidden="true"]')) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    const lines = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1)
    if (!lines.length) continue
    let left = 0, right = screen, light = 1, apart = false, fixed = false
    for (let box: Element | null = holder; box && box !== document.documentElement; box = box.parentElement) {
      const style = getComputedStyle(box), at = box.getBoundingClientRect()
      light *= Number(style.opacity)
      if (style.visibility !== 'visible') light = 0
      // Meant for screen readers alone, shortened with dots on purpose, or in a row that is there to be moved with the finger.
      if ((at.width <= 1 && at.height <= 1) || style.clipPath.startsWith('inset(50%') || style.textOverflow === 'ellipsis') apart = true
      if (/auto|scroll/.test(style.overflowX) && (style.scrollSnapType.startsWith('x') || box.hasAttribute('tabindex'))) apart = true
      if (style.overflowX !== 'visible' && box !== document.body && !fixed) { left = Math.max(left, at.left); right = Math.min(right, at.right) }
      if (style.position === 'fixed') fixed = true
    }
    if (apart) continue
    const name = `“${words.replace(/\s+/g, ' ').slice(0, 40)}”`
    if (light < 0.1) { faded.push(name); continue }
    if (holder.closest('main')) { seen += words.length; if (holder.closest('h1')) heading = true }
    // Wholly outside on the left is where a link waits until somebody reaches it with the Tab key.
    const over = lines.find((r) => r.right > 0 && (r.left < left - 1.5 || r.right > right + 1.5))
    if (over) cut.push(`${name} stands from ${Math.round(over.left)} to ${Math.round(over.right)}, and only ${Math.round(left)} to ${Math.round(right)} can be seen`)
  }
  return { cut, faded, seen, heading }
})

/** What a finger may miss: everything to be tapped that is lower than 44 px. A link within running text is as high as its line, which the guidelines allow. A round or square box is tapped with the words beside it. */
export const tooSmall = (page: Page) => page.evaluate(() => [...document.querySelectorAll('a, button, summary, input, select, textarea')].map((e) => (e.matches('[type="radio"], [type="checkbox"]') && e.closest('label')) || e)
  .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 44 && !e.closest('p:not(.actions, .map-links), .richtext') })
  .map((e) => `${(e.textContent ?? '').trim().slice(0, 24)} (${Math.round(e.getBoundingClientRect().height)}px)`))

/** The pictures and films that a page names for search engines and for whoever shares it, and that do not load as such. */
export async function namedButGone(base: string, html: string) {
  const named = new Set([...html.matchAll(/<meta property="og:(?:image|video)" content="([^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&')))
  const look = (v: unknown): void => { if (typeof v === 'string') { if (/^https?:.*(\/api\/media\/file\/|\/_next\/image\?|\.(png|jpe?g|webp|svg)$)/.test(v)) named.add(v) } else if (v && typeof v === 'object') Object.values(v).forEach(look) }
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) look(JSON.parse(m[1]))
  const asked = await Promise.all([...named].map(async (url) => { const r = await fetch(url.replace(/^https?:\/\/[^/]+/, base)); await r.body?.cancel(); return r.ok && /^(image|video)\//.test(r.headers.get('content-type') ?? '') ? [] : `${url} (${r.status})` }))
  return asked.flat()
}

/** Tags that a reader without styles takes for the end of a line. All others stand in the line. */
const ENDS_LINE = new Set('address article aside blockquote body br caption dd details dialog div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr legend li main nav ol optgroup option p pre section select summary table tbody td textarea tfoot th thead tr ul'.split(' '))
/** Tags that may stand in the middle of a word: a letter set higher, half a word in bold. */
const IN_A_WORD = new Set(['b', 'em', 'i', 's', 'strong', 'sub', 'sup', 'u', 'wbr'])

/**
 * Two parts of a page that only its styles keep apart. A search engine or an assistant that reads the page without them
 * runs them together ("The BoutiqueFinished pieces"), and so does whoever copies a line. A space between them cures it.
 */
export function runTogether(html: string): string[] {
  const found: string[] = [], body = html.slice(Math.max(0, html.indexOf('<body'))).replace(/<(script|style|template|noscript|svg)\b[\s\S]*?<\/\1>/gi, '')
  let last = '', apart = true, tags: string[] = []
  for (const [, comment, tag, words] of body.matchAll(/(<!--[\s\S]*?-->)|<\/?([a-z][a-z0-9-]*)\b(?:"[^"]*"|'[^']*'|[^>"'])*>|([^<]+)/gi)) {
    if (comment) continue
    if (tag) { if (ENDS_LINE.has(tag.toLowerCase())) apart = true; else tags.push(tag.toLowerCase()); continue }
    const line = words.replace(/&#x27;|&rsquo;|&#39;/g, '\u2019').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    if (!apart && tags.length && !tags.every((t) => IN_A_WORD.has(t)) && /[\p{L}\p{N}.,:;!?%)\u201d\u2019"]$/u.test(last) && /^[\p{L}\p{N}(\u201c\u20b9+"]/u.test(line)) found.push(`\u201c${last.trim().slice(-30)}\u201d and \u201c${line.trim().slice(0, 30)}\u201d`)
    last = line; apart = false; tags = []
  }
  return [...new Set(found)]
}
