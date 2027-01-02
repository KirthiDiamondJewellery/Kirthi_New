import fs from 'node:fs'
import http from 'node:http'
import { gzipSync } from 'node:zlib'
import { chromium, webkit, type Browser, type BrowserType } from '@playwright/test'
import sharp from 'sharp'
import { AI_AGENTS } from '../../src/lib/aiAgents'
import { DEFAULT_BANNED, findBanned } from '../../src/lib/bannedVocabulary'
import { lookInto } from '../../src/lib/filmPlace'
import { backCloses, byHand, comesUp, goesOn, goesOnBeneath, menuByKeys, noJump, placesWithin, staysOpen, staysWhileComing } from './keys'
import { provenanceProblems, type MediaLike } from '../../src/lib/mediaRules'
import { check, closeWithCheck, hear, key, openChromium, plan, sleep, until, withKey, type Say } from './lib'
import { barriers, beneathHead, bigLetters, keptTogether, lowWindow, oneForm, oneWayHome, onPaper, sheetCloses, standsOut, staysPut, stopsInSight, wholeWords } from './look'
import { reading, runTogether, tooSmall } from './reading'
import { judge, sameEverywhere } from './vocabulary'

export const WIDTHS = [360, 390, 414, 768, 1024, 1440]
const JS_BUDGET = 170 * 1024
/** The day this site was begun. Nothing on it can be older. */
const BEGUN = Date.parse('2026-12-02')
type Page = { path: string; status: number; headers: Headers; html: string; title: string; description: string; canonical: string; ogImage: string; h1: number; links: string[]; files: string[]; jsonld: unknown[]; noindex: boolean }

/** Whether a page tells search engines to stay away, for all of them or for Google and Bing by name. "none" says the same as "noindex". */
const turnsAway = (html: string) => [...html.matchAll(/<meta name="(?:robots|googlebot|bingbot)" content="([^"]*)"/gi)].some((m) => /noindex|(?<![\w:-])none\b/i.test(m[1]))
/** Where a link on a page leads on this site: written from the root or in full. Anywhere else gives nothing. */
const onSite = (href: string, base: string, site: string) => {
  const to = href.replace(/&amp;/g, '&').replace(/[?#].*$/, '')
  const path = [site, base].map((s) => (to === s ? '/' : to.startsWith(s + '/') ? to.slice(s.length) : '')).find(Boolean) ?? to
  return /^\/(?!\/)/.test(path) ? path.replace(/(?<=.)\/$/, '') : null
}
const isFile = (path: string) => /\.[a-z0-9]{2,5}$/i.test(path)
/** The file of the media library behind an address on a page, whether it is loaded directly or made smaller by the image service. */
const libraryFile = (address: string, base: string) => {
  const at = new URL(address.replace(/&amp;/g, '&').replace(/&#x27;/g, "'"), base), source = at.pathname === '/_next/image' ? new URL(at.searchParams.get('url') ?? '/', base) : at
  return source.pathname.startsWith('/api/media/file/') ? { name: decodeURIComponent(source.pathname.split('/').pop()!), path: source.pathname + source.search } : null
}

const attr = (html: string, re: RegExp) => (html.match(re)?.[1] ?? '').replace(/&amp;/g, '&')
const text = (html: string) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ')

async function get(base: string, path: string, site = base): Promise<Page> {
  const res = await fetch(base + path, { redirect: 'manual' })
  const html = res.status === 200 ? await res.text() : ''
  const jsonld: unknown[] = []
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { const v = JSON.parse(m[1]); jsonld.push(...(Array.isArray(v) ? v : [v])) } catch { jsonld.push({ '@invalid': m[1].slice(0, 80) }) }
  }
  const links = [...new Set([...html.matchAll(/<a\s[^>]*?href="([^"]*)"/g)].map((m) => onSite(m[1], base, site)).filter((l): l is string => l !== null))]
  return {
    path, status: res.status, headers: res.headers, html, links: links.filter((l) => !isFile(l)), files: links.filter(isFile),
    title: attr(html, /<title>([^<]*)<\/title>/), description: attr(html, /<meta name="description" content="([^"]*)"/),
    canonical: attr(html, /<link rel="canonical" href="([^"]*)"/), ogImage: attr(html, /<meta property="og:image" content="([^"]*)"/),
    h1: (html.match(/<h1[\s>]/g) ?? []).length, noindex: turnsAway(html), jsonld,
  }
}

/**
 * Lighthouse on a phone profile, three runs per page, median taken, against the budgets in the brief.
 * Throttling is applied for real (slow 4G, 4x slower processor). Lighthouse's default instead loads the page
 * unthrottled and estimates; that estimate is reported beside the measurement whenever it disagrees.
 */
export async function lighthouseBudgets(base: string, paths: string[], { fail, note, stopped }: Pick<Say, 'fail' | 'note' | 'stopped'>, enough = () => false, trial = false) {
  const { default: lighthouse } = await import('lighthouse')
  const { launch } = await import('chrome-launcher')
  const chrome = await launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu'] })
  closeWithCheck({ close: () => chrome.kill() })
  const left = [...paths]
  const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
  const budgets = { performance: 90, accessibility: 95, 'best-practices': 95, seo: 100 } as const
  for (const path of paths) {
    if (stopped() || enough()) break
    left.shift()
    const runs: { scores: Record<string, number>; lcp: number; cls: number; tbt: number }[] = [], short = new Set<string>()
    for (let i = 0; i < 3; i++) {
      // The slow phone and slow network are really applied while the page loads, rather than estimated afterwards.
      const r = await lighthouse(base + path, { port: chrome.port, output: 'json', logLevel: 'silent', onlyCategories: Object.keys(budgets), throttlingMethod: 'devtools', extraHeaders: key.headers })
      const l = r!.lhr
      // A trial address keeps search engines away on purpose. Everything else that search engines look at still counts.
      if (trial) l.categories.seo.score = without(l.categories.seo.auditRefs, l.audits, 'is-crawlable')
      for (const s of fallsShort(l, ['accessibility', 'best-practices', 'seo'])) if (!(trial && s === 'is-crawlable')) short.add(s)
      runs.push({ scores: Object.fromEntries(Object.keys(budgets).map((k) => [k, Math.round((l.categories[k].score ?? 0) * 100)])), lcp: l.audits['largest-contentful-paint'].numericValue ?? 0, cls: l.audits['cumulative-layout-shift'].numericValue ?? 0, tbt: l.audits['total-blocking-time'].numericValue ?? 0 })
    }
    const m = { ...Object.fromEntries(Object.keys(budgets).map((k) => [k, median(runs.map((r) => r.scores[k]))])), lcp: median(runs.map((r) => r.lcp)), cls: median(runs.map((r) => r.cls)), tbt: median(runs.map((r) => r.tbt)) } as Record<string, number>
    const est = await lighthouse(base + path, { port: chrome.port, output: 'json', logLevel: 'silent', onlyCategories: ['performance'], extraHeaders: key.headers })
    const estimate = est!.lhr.audits['largest-contentful-paint'].numericValue ?? 0
    if (estimate > 2500) note(`${path}: Lighthouse's own estimate of LCP (its default method, modelled from an unthrottled load over this machine's HTTP/1.1) is ${(estimate / 1000).toFixed(2)}s, over 2.5s. With throttling really applied it is ${(m.lcp / 1000).toFixed(2)}s. To be settled on a real phone against the hosted site.`)
    note(`${path}: performance ${m.performance}, accessibility ${m.accessibility}, best practices ${m['best-practices']}, SEO ${m.seo}, LCP ${(m.lcp / 1000).toFixed(2)}s, CLS ${m.cls.toFixed(3)}, blocking time ${Math.round(m.tbt)}ms`)
    if (short.size) note(`${path}: not everywhere the full mark, because of ${[...short].join(', ')}`)
    for (const [k, min] of Object.entries(budgets)) {
      // Lighthouse marks down plain-http test servers and noindex on localhost; neither applies to the deployed site.
      if (m[k] < min) fail(`${path}: ${k} scored ${m[k]}, below ${min}`)
    }
    if (m.lcp > 2500) fail(`${path}: LCP ${(m.lcp / 1000).toFixed(2)}s is over 2.5s`)
    if (m.cls > 0.1) fail(`${path}: CLS ${m.cls.toFixed(3)} is over 0.1`)
  }
  return left
}

/** The score of a category as Lighthouse works it out, with one question left out. */
export function without(refs: { id: string; weight: number }[], audits: Record<string, { score: number | null }>, left: string) {
  const asked = refs.filter((r) => r.id !== left && r.weight > 0 && typeof audits[r.id]?.score === 'number')
  const weight = asked.reduce((n, r) => n + r.weight, 0)
  return weight ? asked.reduce((n, r) => n + r.weight * audits[r.id].score!, 0) / weight : 1
}

/** What a page falls short on, by the names Lighthouse has for its questions, each with the first place it points at. */
export function fallsShort(l: { categories: Record<string, { auditRefs: { id: string; weight: number }[] }>; audits: Record<string, { score: number | null; details?: unknown }> }, categories: string[]) {
  return categories.flatMap((c) => l.categories[c].auditRefs).filter((r) => r.weight > 0 && typeof l.audits[r.id]?.score === 'number' && l.audits[r.id].score! < 1).map((r) => {
    const at = (l.audits[r.id].details as { items?: { node?: { selector?: string } }[] } | undefined)?.items?.[0]?.node?.selector
    return at ? `${r.id} (${at})` : r.id
  })
}

/**
 * Which pages are measured for speed when there is not time for all: first the four that are built each in a way of their own
 * and one of every kind beneath them, then the others. Every day the others begin two places further on, and two of them at
 * least are always measured, so a nightly run comes round to every one.
 */
export function measuredFirst(paths: string[], day = Math.floor(Date.now() / 86_400_000)) {
  const own = ['/', '/shop', '/journal', '/contact'], first = [...paths.filter((p) => own.includes(p)), ...ofEachKind(paths.filter((p) => p.split('/').length > 2), 1)]
  const rest = paths.filter((p) => !first.includes(p)), at = rest.length ? (day * 2) % rest.length : 0
  return { first, rest: [...rest.slice(at), ...rest.slice(0, at)] }
}

/** Of a large site a few pages of every kind: /shop/a-ring is one of the pieces, /shop/collections/spring one of the collections. Those right beneath the home page are all of a kind of their own. */
export function ofEachKind(paths: string[], n: number) {
  const seen = new Map<string, number>()
  return paths.filter((p) => {
    const kind = p.split('/').length > 2 ? p.slice(0, p.lastIndexOf('/')) : null
    if (kind === null) return true
    seen.set(kind, (seen.get(kind) ?? 0) + 1)
    return seen.get(kind)! <= n
  })
}

/** Follows every internal link from the home page, or from other pages if they are named. */
export async function crawl(base: string, site = base, stopped = () => false, pages = new Map<string, Page>(), from = ['/']) {
  const queue = [...from]
  while (queue.length && pages.size < 3000 && !stopped()) {
    const path = queue.shift()!
    if (pages.has(path)) continue
    const p = await get(base, path, site)
    pages.set(path, p)
    for (const l of p.links) if (!pages.has(l) && !queue.includes(l) && !l.startsWith('/api') && !l.startsWith('/admin') && l !== '/page-not-found') queue.push(l)
  }
  return pages
}

/** What a public page may load: nothing from outside the site, except what a visitor asks for with a tap: a film of YouTube or Vimeo, or a map of Google. Written out here a second time on purpose, so that it cannot be loosened in passing. */
const POLICY = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://www.google.com/maps/; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'"

/**
 * The settings that are secrets, by their names in .env.example. Those of a developer's machine are not among them: no site
 * ever has them. The key for Bing is not one either: it lies on the site for everybody to read, which is how it works.
 */
export const secretNames = () => fs.readFileSync('.env.example', 'utf8').split('\n').flatMap((l) => l.match(/^(\w*(?:SECRET|TOKEN|PASS|KEY|DATABASE_URL)\w*)=/)?.[1] ?? []).filter((n) => !/^(TEST|VERIFY)_|^INDEXNOW_KEY$/.test(n))

/** Every list and every setting the site has, from the file that is made of the configuration: a new one is asked for without anybody remembering it. */
export function doors(types = fs.readFileSync('src/payload-types.ts', 'utf8')) {
  const names = (block: string) => [...(types.match(new RegExp(`\n  ${block}: \\{\n([\\s\\S]*?)\n  \\};`))?.[1] ?? '').matchAll(/^ {4}'?([\w-]+)'?:/gm)].map((m) => m[1])
  return { lists: names('collections'), settings: names('globals') }
}

/** Whether a photograph lies behind the name on the card for messages. Its upper right holds no words: without a photograph it is one flat colour. */
export async function photographed(card: Buffer) {
  // The corner is cut out first and measured then: sharp measures a picture as it came, whatever else it is asked to do with it.
  const corner = await sharp(card).extract({ left: 700, top: 40, width: 460, height: 340 }).removeAlpha().png().toBuffer()
  return (await sharp(corner).stats()).channels.some((c) => c.stdev >= 1)
}

const sitemapPaths = async (base: string, site: string) =>
  [...(await (await fetch(base + '/sitemap.xml')).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(site, '') || '/')

export async function siteChecks(base: string, site: string, opts: { admin?: { email: string; password: string }; build?: { dir: string; secrets: Record<string, string> }; /** Entries of a test that nobody has put into the menu. */ unlinked?: RegExp; /** An address of the host, not the house's own: complete, and meant to stay out of every search. */ trial?: boolean }) {
  let pages = new Map<string, Page>()

  await check('crawl', 'Crawl: every internal link from the home page', async ({ fail, note, stopped }) => {
    pages = await crawl(base, site, stopped)
    const inSitemap = new Set(await sitemapPaths(base, site))
    // A page that nothing leads to is a fault of its own. It is read all the same, so that every other check sees it too.
    const alone = [...inSitemap].filter((s) => !pages.has(s))
    for (const s of alone) if (!opts.unlinked?.test(s)) fail(`${s} is in the sitemap but nothing links to it (orphan)`)
    await crawl(base, site, stopped, pages, alone)
    const titles = new Map<string, string>(), descriptions = new Map<string, string>()
    let noImage = 0
    for (const p of pages.values()) {
      if (p.status >= 300 && p.status < 400) { fail(`${p.path} is linked internally but redirects (${p.status}). Link straight to the final address.`); continue }
      if (p.status !== 200) { fail(`${p.path} returned ${p.status}`); continue }
      if (!p.title) fail(`${p.path} has no title`)
      else if (titles.has(p.title)) fail(`${p.path} and ${titles.get(p.title)} share the title “${p.title}”`)
      else titles.set(p.title, p.path)
      if (!p.description) fail(`${p.path} has no description`)
      else if (descriptions.has(p.description)) fail(`${p.path} and ${descriptions.get(p.description)} share a description`)
      else descriptions.set(p.description, p.path)
      if (!p.canonical) fail(`${p.path} has no canonical`)
      else if (p.canonical !== site + (p.path === '/' ? '' : p.path)) fail(`${p.path} canonical is ${p.canonical}`)
      if (p.h1 !== 1) fail(`${p.path} has ${p.h1} h1 elements`)
      if (!p.noindex && !inSitemap.has(p.path)) fail(`${p.path} is not in the sitemap`)
      if (!p.ogImage) noImage++
    }

    const files = new Map([...pages.values()].flatMap((p) => p.files.map((f) => [f, p.path] as const)))
    for (const [file, from] of files) { const r = await fetch(base + file, { redirect: 'manual' }); await r.body?.cancel(); if (r.status !== 200) fail(`${from} links to the file ${file}, which returned ${r.status}`) }
    const map = await (await fetch(base + '/sitemap.xml')).text()
    for (const [, day] of map.matchAll(/<lastmod>([^<]*)<\/lastmod>/g)) if (!(Date.parse(day) >= BEGUN && Date.parse(day) < Date.now() + 86_400_000)) { fail(`The sitemap says that a page was last changed on “${day}”, which cannot be`); break }
    note(`${pages.size} pages crawled: ${[...pages.keys()].join(', ')}`)
    if (files.size) note(`${files.size} linked files opened: ${[...files.keys()].slice(0, 12).join(', ')}${files.size > 12 ? ' and more' : ''}`)
    note(`${inSitemap.size} addresses in the sitemap`)
    if (noImage) fail(`${noImage} page(s) have no sharing image`)
  })

  await check('addresses', 'Addresses: one spelling, one hop, clean 404', async ({ fail, note }) => {
    const hop = async (path: string, headers: Record<string, string> = {}) => { const r = await fetch(base + path, { redirect: 'manual', headers }); return { status: r.status, to: r.headers.get('location') ?? '' } }
    const a = await hop('/Shop/'); if (a.status !== 301 || !a.to.endsWith('/shop')) fail(`/Shop/ should 301 to /shop in one hop, got ${a.status} ${a.to}`)
    const b = await hop('/journal/'); if (b.status !== 301 || !b.to.endsWith('/journal')) fail(`/journal/ should 301 to /journal, got ${b.status} ${b.to}`)
    const c = await hop('/no-such-page-here'); if (c.status !== 404) fail(`An unknown address should return 404, got ${c.status}`)
    if (base.startsWith('http://localhost')) {
      // fetch cannot send a different Host header, so this one request is made by hand.
      const d = await new Promise<{ status: number; to: string }>((resolve, reject) => http.get(base + '/Shop/', { headers: { host: 'www.example.test' } }, (r) => { r.resume(); resolve({ status: r.statusCode ?? 0, to: String(r.headers.location ?? '') }) }).on('error', reject))
      if (d.status !== 301 || d.to !== 'https://example.test/shop') fail(`www, capitals and a slash should be put right in one step, got ${d.status} ${d.to}`)
    } else if (opts.trial) note('Not asked: whether www leads to the plain address. A trial address has no www.')
    else {
      const u = new URL(base); const d = await fetch(`${u.protocol}//www.${u.host}/shop`, { redirect: 'manual' }).then((r) => ({ status: r.status, to: r.headers.get('location') ?? '' })).catch(() => ({ status: 0, to: '' }))
      if (d.status !== 301 || !d.to.startsWith(base + '/shop')) fail(`www should 301 to the bare domain, got ${d.status} ${d.to}`)
    }
    const e = await hop('/shop?product=anything'); if (e.status !== 301 || !e.to.endsWith('/shop')) fail(`/shop?product=… should 301 to /shop, got ${e.status} ${e.to}`)
    const f = await hop('/old-page.html'); if (f.status !== 404) fail(`An unknown address ending in .html should return 404, got ${f.status}`)
    note(`Checked: capitals and trailing slash, unknown address, ${opts.trial ? '' : 'www host, '}legacy /shop?product= address, an old .html address.`)
  })

  await check('discoverability', 'Found by search engines and AI assistants: robots, llms.txt, feed, sharing image', async ({ fail, note }) => {
    const robots = await (await fetch(base + '/robots.txt')).text()
    const groups = robots.split(/\n\s*\n/).map((g) => g.trim())
    const closed: string[] = []
    for (const { agent, company } of AI_AGENTS) {
      const g = groups.find((x) => new RegExp(`^User-Agent: ${agent}$`, 'im').test(x))
      if (!g) fail(`robots.txt does not name ${agent} (${company})`)
      else if (/^Disallow: \/$/m.test(g)) closed.push(agent)
    }
    note(`${AI_AGENTS.length} AI agents from ${new Set(AI_AGENTS.map((a) => a.company)).size} companies are named in robots.txt.${closed.length ? ` Closed by Site settings: ${closed.join(', ')}.` : ' All are admitted.'}`)
    const general = groups.find((x) => /^User-Agent: \*$/im.test(x)) ?? ''
    if (!/^Allow: \/$/m.test(general)) fail('robots.txt does not admit ordinary search engines')

    const llms = await fetch(base + '/llms.txt'); const body = await llms.text()
    if (!llms.ok || !/^# \S/.test(body)) fail('llms.txt is missing or has no title')
    for (const h of ['## Facts', '## Pages', '## Contact']) if (!body.includes(h)) fail(`llms.txt has no “${h.slice(3)}” section`)
    // The later pages of a long list are left out: what stands on them is listed itself.
    for (const p of pages.values()) if (p.status === 200 && !p.noindex && !/\/page\/\d+$/.test(p.path) && !body.includes(`(${site}${p.path === '/' ? '' : p.path})`)) fail(`llms.txt does not list ${p.path}`)
    note(`llms.txt: ${body.split('\n').length} lines.`)

    const feed = await fetch(base + '/journal/feed.xml'); const xml = await feed.text()
    if (!feed.ok || !xml.startsWith('<?xml') || !xml.includes('<rss')) fail('The Journal feed is missing or not valid RSS')
    if (!/<link rel="alternate" type="application\/rss\+xml"/.test(pages.get('/')?.html ?? '')) fail('Pages do not point to the Journal feed')

    for (const p of pages.values()) {
      if (p.status !== 200) continue
      if (!p.ogImage) { fail(`${p.path} has no sharing image`); continue }
      if (!/<meta name="twitter:image"/.test(p.html)) fail(`${p.path} has no twitter:image`)
      if (!p.noindex && !/max-image-preview:large/.test(p.html)) fail(`${p.path} does not allow large image previews in search results`)
    }
    // A message shows the picture of a page only when it is light enough: WhatsApp takes 600 KB, and asks for no modern format.
    const pictures = new Map([...pages.values()].filter((p) => p.status === 200 && p.ogImage).map((p) => [p.ogImage, p.path]))
    for (const [src, path] of pictures) {
      const r = await fetch(src.replace(site, base), { headers: { accept: '*/*' } }).catch(() => null)
      if (!r?.ok) { await r?.body?.cancel(); fail(`The sharing image of ${path} does not load (${r?.status ?? 'no answer'})`); continue }
      const kb = (await r.arrayBuffer()).byteLength / 1024, kind = r.headers.get('content-type') ?? ''
      if (!/^image\/(jpeg|png)$/.test(kind)) fail(`${path} is shared with a picture that is not a JPEG or PNG (${kind || 'no kind named'})`)
      if (kb > 600) fail(`${path} is shared with a picture of ${Math.round(kb)} KB, and WhatsApp takes 600`)
    }
    note(`${pictures.size} sharing image${pictures.size === 1 ? '' : 's'} opened, for ${pages.size} pages.`)
    const img = pages.get('/')?.ogImage
    if (img) {
      const r = await fetch(img.replace(site, base)); const buf = Buffer.from(await r.arrayBuffer())
      if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('image/')) fail('The sharing image does not load')
      else {
        // Drawn by the site it is exactly 1200×630. A photograph the owner chose is as wide, in nearly the same shape.
        const { width = 0, height = 1 } = await sharp(buf).metadata()
        if (img.endsWith('/share.png') ? width !== 1200 || height !== 630 : width < 1200 || Math.abs(width / height - 1200 / 630) > 0.1) fail(`The sharing image is ${width}×${height}, not 1200×630`)
        else note(`Sharing image: ${width}×${height}, ${(buf.length / 1024).toFixed(0)} KB${img.endsWith('/share.png') ? ', composed from the logo and name' : ''}.`)
      }
    }
    for (const icon of ['/favicon.ico', '/icon.png', '/apple-icon.png', '/icon-192.png', '/manifest.webmanifest']) if (!(await fetch(base + icon)).ok) fail(`${icon} is missing`)
    const head = pages.get('/')?.html ?? ''
    for (const [what, re] of [['a favicon', /<link rel="icon"[^>]*favicon\.ico/], ['a PNG icon', /<link rel="icon"[^>]*icon\.png/], ['an Apple touch icon', /<link rel="apple-touch-icon"/], ['a web manifest', /<link rel="manifest"/]] as const) if (!re.test(head)) fail(`The home page does not declare ${what}`)
    note('Favicon (16 to 64 px), 192 and 512 px icons, Apple touch icon and web manifest are served and declared.')
    const org = [...pages.values()].flatMap((p) => p.jsonld).find((j) => (j as { '@type'?: string })['@type'] === 'Organization') as Record<string, unknown> | undefined
    if (!org?.foundingDate) fail('Organization data has no founding date')
  })

  await check('crawlers', 'Read as each crawler: Google, Bing and every AI agent gets every page, complete, without JavaScript', async ({ fail, note, stopped }) => {
    const robots = await (await fetch(base + '/robots.txt')).text()
    const groups = robots.split(/\n\s*\n/).map((g) => g.trim())
    /** What robots.txt tells this agent about this path: the longest matching rule wins, as crawlers apply it. */
    const permitted = (agent: string, path: string) => {
      const g = groups.find((x) => new RegExp(`^User-Agent: ${agent}$`, 'im').test(x)) ?? groups.find((x) => /^User-Agent: \*$/im.test(x)) ?? ''
      let best = { len: -1, allow: true }
      for (const line of g.split('\n')) { const m = line.match(/^(Allow|Disallow):\s*(\S*)/i); if (m && m[2] && path.startsWith(m[2]) && m[2].length > best.len) best = { len: m[2].length, allow: m[1].toLowerCase() === 'allow' } }
      return best.allow
    }
    const words = (html: string) => text(html.slice(html.indexOf('<main'), html.indexOf('</main>'))).trim().split(/\s+/).length
    const paths = [...pages.values()].filter((p) => p.status === 200 && !p.noindex).map((p) => p.path)
    // A page may ask not to be listed. If the home page does, the whole site is on its way out of every search.
    if (!paths.includes('/')) fail('The home page tells search engines to stay away')
    for (const p of paths) for (const two of runTogether(pages.get(p)!.html)) fail(`${p}: whoever reads it without its styles runs these together: ${two}`)
    const asBrowser = new Map(paths.map((p) => [p, words(pages.get(p)!.html)]))
    const agents = [...AI_AGENTS.map((a) => a.agent), 'Slurp', 'YandexBot', 'facebookexternalhit', 'Twitterbot', 'LinkedInBot', 'WhatsApp']
    // On a large site Google, Bing and ChatGPT read every page, and the others three of every kind.
    const some = paths.length > 40 ? ofEachKind(paths, 3) : paths
    let reads = 0
    for (const agent of agents) {
      if (stopped()) return
      const ua = `Mozilla/5.0 (compatible; ${agent}/1.0)`
      for (const path of ['Googlebot', 'Bingbot', 'OAI-SearchBot'].includes(agent) ? paths : some) {
        if (!permitted(agent, path)) { fail(`robots.txt turns ${agent} away from ${path}`); continue }
        const r = await fetch(base + path, { headers: { 'user-agent': ua, accept: 'text/html' }, redirect: 'manual' })
        reads++
        if (r.status !== 200) { fail(`${agent} gets ${r.status} for ${path}`); continue }
        const away = /noindex|none/i.test(r.headers.get('x-robots-tag') ?? '')
        if (away && !opts.trial) fail(`${path} tells ${agent} not to index it (header)`)
        // Before the move the unfinished site must not stand beside the present one, and afterwards no second copy beside the real one.
        if (!away && opts.trial) fail(`${path} lets ${agent} list it, although this is a trial address`)
        const html = await r.text()
        if (turnsAway(html)) fail(`${path} tells ${agent} not to index it (meta tag)`)
        if ((html.match(/<h1[\s>]/g) ?? []).length !== 1) fail(`${agent} does not get a heading on ${path}`)
        const n = words(html)
        if (n < 8) fail(`${agent} gets almost no text on ${path} (${n} words)`)
        // Every reader gets the same page a person gets: nothing is hidden from, or shown only to, a crawler.
        if (Math.abs(n - asBrowser.get(path)!) > 3) fail(`${agent} gets a different page from a browser on ${path} (${n} words against ${asBrowser.get(path)})`)
        if (!new RegExp(`<link rel="canonical" href="${site}${path === '/' ? '' : path}"`).test(html)) fail(`${agent} gets no correct canonical on ${path}`)
      }
      for (const file of ['/sitemap.xml', '/llms.txt', '/robots.txt']) { const r = await fetch(base + file, { headers: { 'user-agent': ua } }); reads++; if (!r.ok) fail(`${agent} gets ${r.status} for ${file}`) }
    }
    const perPage = paths.map((p) => `${p}: ${asBrowser.get(p)} words`).join('; ')
    note(`${agents.length} crawlers (${AI_AGENTS.length} search and AI agents, plus Yahoo, Yandex and the link-preview readers of Facebook, X, LinkedIn and WhatsApp) each read ${some.length === paths.length ? `${paths.length} pages` : `${some.length} of ${paths.length} pages (Google, Bing and ChatGPT all of them)`} and three files: ${reads} reads, all complete, all identical to what a browser gets, none marked noindex.`)
    note(`Readable text without JavaScript: ${perPage}.`)
    note('This proves the site itself admits and serves every crawler. It cannot test what a firewall or CDN in front of the live domain does.')
  })

  await check('structured-data', 'Structured data: valid, and the same facts on every page', async ({ fail, note }) => {
    // What the house speaks of by itself. Other things stand inside these.
    const ours = ['Organization', 'WebSite', 'BreadcrumbList', 'Product', 'BlogPosting', 'JewelryStore', 'FAQPage', 'CollectionPage', 'Article', 'VideoObject', 'Person'], ownPage = ['Product', 'BlogPosting', 'Article', 'CollectionPage', 'JewelryStore']
    const orgs = new Set<string>(), named = new Set<string>(), meant = new Map<string, string>(), addresses = new Map<string, string>(), better = new Set<string>(); let n = 0
    for (const p of pages.values()) for (const raw of p.jsonld) {
      const j = raw as Record<string, unknown>; n++
      if (j['@invalid']) { fail(`${p.path}: a JSON-LD block is not valid JSON`); continue }
      const type = String(j['@type'])
      if (!ours.includes(type)) { fail(`${p.path}: unexpected type ${type}`); continue }
      const v = judge(j)
      for (const w of v.wrong) fail(`${p.path}: ${w}`)
      v.better.forEach((b) => better.add(b)); v.named.forEach((id) => named.add(id)); v.meant.forEach((id) => meant.set(id, p.path)); v.addresses.forEach((a) => addresses.set(a, p.path))
      if (type === 'Organization') orgs.add(JSON.stringify(j))
      if (j.aggregateRating || j.review) fail(`${p.path}: ${type} carries a rating or review`)
      if (type === 'BreadcrumbList') for (const i of j.itemListElement as { item: string }[]) if (!String(i.item).startsWith(site)) fail(`${p.path}: breadcrumb ${i.item} is not an absolute address on this site`)
      if (ownPage.includes(type) && p.canonical && j.url !== p.canonical) fail(`${p.path}: ${type} says its page is ${String(j.url)}, and the page says ${p.canonical}`)
    }
    if (orgs.size > 1) fail('The Organization details differ between pages')
    for (const [id, path] of meant) if (!named.has(id)) fail(`${path}: the data speak of ${id}, which no page describes`)
    // Every address of the house in the data opens: the pages, the photographs, the films.
    const own = [...addresses].flatMap(([address, path]) => { const to = address.slice(site.length).replace(/#.*/, '') || '/'; return address.startsWith(site) && !pages.has(to) ? [{ to, path }] : [] })
    for (let i = 0; i < own.length; i += 8) await Promise.all(own.slice(i, i + 8).map(async ({ to, path }) => {
      const r = await fetch(base + to, { redirect: 'manual', headers: { range: 'bytes=0-1' } })
      await r.body?.cancel()
      if (!r.ok) fail(`${path}: the data name ${to}, which returned ${r.status}`)
    }))
    const facts = sameEverywhere([...pages.values()])
    facts.wrong.forEach(fail)
    note(`${n} JSON-LD blocks on ${pages.size} pages read by the vocabulary of schema.org and by what Google asks for, with ${own.length} addresses of files. ${facts.places ? `Name, address and number of ${facts.places} boutique(s) compared wherever they stand.` : 'No boutique is entered yet.'}`)
    if (better.size) note(`Google would like to have as well, where the house has it: ${[...better].sort().join('; ')}.`)
  })

  await check('content-rules', 'Content rules: vocabulary, placeholder text, outside assets', async ({ fail, note }) => {
    const banned = DEFAULT_BANNED
    for (const p of pages.values()) {
      const t = text(p.html)
      for (const term of findBanned(t, banned)) fail(`${p.path} uses “${term}”`)
      // A gap that somebody still has to fill in stands in square brackets. The admin refuses to publish one; this looks once more.
      const gap = t.match(/\[[^[\]]{1,80}\]/); if (gap) fail(`${p.path} has a gap that nobody has filled in: ${gap[0]}`)
      for (const re of [/lorem ipsum/i, /\bTODO\b/, /\bplaceholder\b/i, /\bcoming soon\b/i, /\bsample (piece|product)\b/i, /!/]) {
        const m = t.match(re); if (m) fail(`${p.path} contains “${m[0]}”${m[0] === '!' ? ' (the house does not use exclamation marks)' : ''}`)
      }
      // An iPhone makes a link to call out of every number that is long enough, unless the page says no. The number of a certificate has ten digits.
      if (p.status === 200 && !/<meta name="format-detection" content="[^"]*telephone=no/.test(p.html)) fail(`${p.path} lets an iPhone make a link to call out of any long number`)
      // The words of a page may link anywhere: a photographer in the credits, a source under an article. Everything the page loads, and its header and footer, stays on the list.
      const main = p.html.slice(p.html.indexOf('<main'), p.html.indexOf('</main>'))
      for (const m of p.html.replace(main, () => main.replace(/<a\s[^>]*>/g, '')).matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)) {
        const u = m[1]
        if (!u.startsWith(site) && !u.startsWith(base) && !/^https:\/\/(wa\.me|www\.google\.com\/maps|maps\.google\.com|maps\.app\.goo\.gl)\//.test(u)) fail(`${p.path} loads or links ${u}, which is not on the allowlist`)
      }
    }
    const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]))
    let files = 0
    for (const f of walk('src').filter((f) => /\.(tsx?|css)$/.test(f) && !/payload-types|migrations|bannedVocabulary/.test(f))) {
      files++
      for (const term of findBanned(fs.readFileSync(f, 'utf8'), banned)) fail(`${f} contains “${term}”`)
    }
    note(`${pages.size} pages and ${files} source files scanned for: ${banned.join(', ')}.`)
  })

  await check('outside', 'No page asks another website for anything by itself: not when it opens, and not when somebody reads it to the end', async ({ fail, note, stopped }) => {
    // The words of a page are read above. What its scripts ask for is seen only in a browser, and a film, a map or a counter would be asked for there.
    const own = new Set([base, site].map((a) => new URL(a).host)), browser = await openChromium(), queue = [...pages.values()].filter((p) => p.status === 200).map((p) => p.path), seen = queue.length
    await Promise.all([0, 1, 2].map(async () => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage(), asked = new Set<string>()
      // Nothing gets out of here: another website is never really asked.
      await ctx.route((u) => /^(http|ws)/.test(u.protocol) && !own.has(u.host), (r) => { asked.add(r.request().url()); return r.abort() })
      for (let path = queue.shift(); path !== undefined && !stopped(); path = queue.shift()) {
        asked.clear()
        await page.goto(base + path, { waitUntil: 'load' })
        await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight && y < 40_000; y += innerHeight) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)) } })
        await page.waitForTimeout(400)
        // A greeting in advance tells the other website that somebody is here, and no request is seen of it.
        const greeted = await page.evaluate(() => [...document.querySelectorAll<HTMLLinkElement>('link[rel~="preconnect"], link[rel~="dns-prefetch"]')].map((l) => l.href).filter((h) => new URL(h).host !== location.host))
        for (const u of asked) fail(`${path} asks ${u.slice(0, 120)} before anybody has tapped on anything`)
        for (const u of greeted) fail(`${path} greets ${u} in advance`)
      }
      await ctx.close()
    }))
    await browser.close()
    if (!seen) fail('There was no page to look at')
    note(`${seen} pages opened in a browser and read to the end at 390 px.`)
  })

  await check('media-rules', 'Every photograph and film on the site has words for those who cannot see it, a known origin, and opens', async ({ fail, note, wait }) => {
    const shown = new Map<string, { path: string; page: string }>()
    for (const p of pages.values()) for (const [tag, kind] of p.html.matchAll(/<(img|video)\b[^>]*>/g)) {
      const files = [...tag.matchAll(/\s(?:src|poster)="([^"]*)"/g)].flatMap((m) => libraryFile(m[1], base) ?? [])
      for (const f of files) if (!shown.has(f.name)) shown.set(f.name, { path: f.path, page: p.path })
      if (files.length && !(kind === 'img' ? /\salt="\s*[^"\s]/ : /\saria-label="\s*[^"\s]/).test(tag)) fail(`${p.path}: a ${kind === 'img' ? 'photograph' : 'film'} (${files[0].name}) has no words for those who cannot see it`)
    }
    if (!shown.size) return wait('No page shows a photograph or film yet.')
    // Two bytes are enough to know that a file is there. A film is not fetched whole for that.
    for (const [name, { path, page }] of shown) {
      const r = await fetch(base + path, { headers: { range: 'bytes=0-1' } }), reader = r.body?.getReader(), got = (await reader?.read())?.value?.length
      await reader?.cancel()
      if (!r.ok || !got) fail(`${page} shows ${name}, which does not open (${r.status}${r.ok ? ', empty' : ''})`)
      else if (r.headers.get('content-type')?.startsWith('video/')) {
        if (r.status !== 206 || got !== 2) { fail(`${page}: the film ${name} is not handed out in the pieces that are asked for, so no iPhone plays it`); continue }
        // Whether it says where it was taken stands in its table.
        const film = await lookInto(async (at, length) => new Uint8Array(await (await fetch(base + path, { headers: { range: `bytes=${at}-${at + length - 1}` } })).arrayBuffer()), Number(r.headers.get('content-range')?.split('/')[1]))
        if (!film?.readable || (await film.tells())) fail(`${page} shows ${name}, a film that ${film?.readable ? 'says where it was taken' : 'cannot be read'}`)
      }
    }
    // Whoever does not need the captions of a film never notices that they are gone.
    const said = new Map([...pages.values()].flatMap((p) => [...p.html.matchAll(/<track\b[^>]*\ssrc="([^"]*)"/g)].map((m) => [m[1].replace(/&amp;/g, '&'), p.path] as const)))
    for (const [address, page] of said) {
      const r = await fetch(new URL(address, base)), words = await r.text()
      if (!r.ok || !words.startsWith('WEBVTT')) fail(`${page}: the captions of a film do not open (${r.status})`)
    }
    // A visitor waits for the first photograph of a page. A phone has two to three points for each of the page's, so most of them ask for the copy of 1200.
    const first = new Map<string, string>()
    for (const p of pages.values()) for (const [tag] of p.html.matchAll(/<img\b[^>]*\sfetchpriority="high"[^>]*>/gi)) {
      const copies = attr(tag, /\ssrcset="([^"]*)"/i).replace(/&#x27;/g, "'").split(', ').map((c) => c.split(' ')).filter(([address, w]) => address && parseInt(w) <= 1200 && libraryFile(address, base))
      if (copies.length && !first.has(copies.at(-1)![0])) first.set(copies.at(-1)![0], p.path)
    }
    let heaviest = 0
    for (const [copy, page] of first) {
      const r = await fetch(new URL(copy, base), { headers: { accept: 'image/avif,image/webp,*/*' } }), weight = (await r.arrayBuffer()).byteLength / 1024
      if (!r.ok) { fail(`${page}: the copy of its first photograph that a phone asks for does not open (${r.status})`); continue }
      heaviest = Math.max(heaviest, weight)
      if (weight > 200) fail(`${page}: its first photograph weighs ${Math.round(weight)} KB on a phone, over 200`)
    }
    if (first.size) note(`The first photograph of a page weighs at most ${Math.round(heaviest)} KB on a phone (${first.size} looked at).`)
    if (!opts.admin) return note(`${shown.size} photographs and films on ${pages.size} pages have their words, and open. Their origin is known only inside the admin, and was not looked at.`)
    const { token } = (await (await fetch(base + '/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(opts.admin) })).json()) as { token?: string }
    // The rule itself is asked, not the mark “ready”: that one was worked out when the file was last saved.
    const library = new Map(((await (await fetch(base + '/api/media?limit=0&depth=0', { headers: { authorization: `JWT ${token}` } })).json()) as { docs: (MediaLike & { filename: string })[] }).docs.map((m) => [m.filename, m]))
    for (const [name, { page }] of shown) { const m = library.get(name); if (!m) fail(`${page} shows ${name}, which is not in the library`); else for (const why of provenanceProblems(m)) fail(`${page} shows ${name}: ${why}`) }
    note(`${shown.size} photographs and films on ${pages.size} pages: each has its words, a complete origin, and opens.`)
  })

  await check('sharing-photo', 'The card that stands for the house in a message carries a real photograph', async ({ note, wait }) => {
    const card = Buffer.from(await (await fetch(base + '/share.png')).arrayBuffer())
    if (!(await photographed(card))) return wait('Until the owner uploads a photograph for it, the card shows the logo and the name on the ground of the house.')
    note('The card shows a photograph behind the name.')
  })

  await check('security', 'Security: headers, doors closed to strangers, no secrets shipped', async ({ fail, note }) => {
    // Every page carries the headers, not only the first one. A page that is not there is a page as well.
    const all = [...pages.values()].filter((p) => p.status === 200).concat({ ...(await get(base, '/no-such-page-here')), path: '/no-such-page-here' })
    if (!all.some((p) => p.path === '/')) all.unshift(await get(base, '/'))
    for (const { path, headers: h } of all) {
      const where = path === '/' ? 'The home page' : path
      for (const k of ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'referrer-policy', 'x-frame-options', 'permissions-policy']) if (!h.get(k)) fail(`${where} is missing the ${k} header`)
      if (h.get('x-powered-by')) fail(`The server announces what it runs on (x-powered-by), on ${path}`)
      if (h.get('critical-ch')) fail(`${where} makes Chrome fetch it twice when a visit begins with it (critical-ch: ${h.get('critical-ch')})`)
      const csp = h.get('content-security-policy') ?? ''
      if (csp && csp !== POLICY) fail(`${where}: the security policy is not the one that was decided on${/https?:|\*/.test(csp.replace(/frame-src [^;]*/, (f) => (POLICY.includes(f) ? '' : f))) ? ', and lets something in from outside the site' : ''}: ${csp}`)
      if (h.get('strict-transport-security') && !(Number(h.get('strict-transport-security')!.match(/max-age=(\d+)/)?.[1]) >= 86400)) fail(`${where} does not tell browsers to use https for at least a day`)
    }
    const adminHeaders = (await fetch(base + '/admin')).headers
    if (!/noindex/.test(adminHeaders.get('x-robots-tag') ?? '')) fail('/admin is not marked noindex')
    for (const want of ["frame-ancestors 'self'", "base-uri 'self'", "object-src 'none'"]) if (!(adminHeaders.get('content-security-policy') ?? '').includes(want)) fail(`The admin's security policy does not say ${want}`)
    const robots = await (await fetch(base + '/robots.txt')).text()
    if (!/Disallow: \/admin/.test(robots)) fail('robots.txt does not close /admin')
    if (!robots.includes(`Sitemap: ${site}/sitemap.xml`)) fail('robots.txt does not name the sitemap')

    // A stranger: may read nothing through the data interface, change nothing, start no timed work and make no account. Every
    // list and every setting is asked, with its earlier versions. The number belongs to no entry: whoever hears "not found"
    // instead of "not allowed" has got past the door. 501 comes from a list that has no door at all. And the system's own list
    // of what each member of staff has set in the admin tells everybody "nothing here", in the same words, with 200.
    const { lists, settings } = doors()
    if (lists.length < 20 || settings.length < 8) fail(`Only ${lists.length} lists and ${settings.length} settings were found to ask for`)
    const send = (path: string, body: object, method = 'POST') => fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const read = [...lists, ...settings.map((g) => `globals/${g}`)].flatMap((n) => [`/api/${n}`, `/api/${n}/versions`])
    for (const p of read) { const r = await fetch(base + p), said = await r.text(); if (![401, 403, 404, 501].includes(r.status) && said !== '{"message":"Not Found","value":null}') fail(`${p} answers a stranger with ${r.status}`) }
    const change = [...lists.flatMap((n) => [['POST', `/api/${n}`], ...['PATCH', 'DELETE'].flatMap((m) => [[m, `/api/${n}/999999999`], [m, `/api/${n}?where[id][equals]=999999999`]])]), ...settings.map((g) => ['POST', `/api/globals/${g}`]), ['POST', '/api/enquiries/look']]
    for (const [method, p] of change) { const { status } = await send(p, {}, method); if (![401, 403, 501].includes(status)) fail(`A stranger who sends ${method} to ${p} is not turned away but answered with ${status}`) }
    // The host calls these by the clock. A stranger has to hear "not allowed". "Not found" would mean that the host finds nothing there either.
    const timed = (JSON.parse(fs.readFileSync('vercel.json', 'utf8')) as { crons: { path: string }[] }).crons.map((c) => c.path)
    for (const p of timed) { const { status } = await fetch(base + p); if (status !== 401) fail(`${p}, which the host calls by the clock, answers a stranger with ${status} instead of 401${status === 404 ? ', so the host does not reach it either' : ''}`) }
    for (const [p, body] of [['/api/pieces', { name: 'x' }], ['/api/enquiries', { name: 'x', phone: '1' }], ['/api/users', { email: 'x@test.invalid', password: 'a long enough pass phrase' }], ['/api/users/first-register', { email: 'x@test.invalid', password: 'a long enough pass phrase' }], ['/api/globals/site-settings', { name: 'x' }],
      // The doors of the second step at sign-in: past it, to a new one, to new spare codes, and to one taken off.
      ['/api/users/second-step', { code: '123456' }], ['/api/users/second-step/set-up', { code: '123456' }], ['/api/users/second-step/spare-codes', { code: '123456' }], ['/api/users/1/second-step/take-off', {}]] as const) if ((await send(p, body)).ok) fail(`A stranger could write to ${p}`)

    // The image service works for the house's own pictures only, and makes one picture once.
    const image = async (url: string) => (await fetch(`${base}/_next/image?url=${encodeURIComponent(url)}&w=640&q=75`)).status
    if ((await image('/logo.png')) !== 200) fail('The image service does not serve the logo')
    for (const [url, what] of [['https://somebody.public.blob.vercel-storage.com/picture.jpg', 'a picture from somebody else’s storage'], ['https://example.com/picture.jpg', 'a picture from another site'], ['/logo.png?again=1', 'the same picture again under another address']]) if ((await image(url)) === 200) fail(`The image service converts ${what}`)

    if (opts.build) {
      const { dir, secrets } = opts.build
      // Every secret the site knows must be looked for. A new one in .env.example without a value to look for fails here.
      const named = secretNames()
      for (const n of named) if ((secrets[n] ?? '').length < 12) fail(`The build has no value for ${n}, so nobody would notice it in what is sent to browsers`)
      const walk = (d: string): string[] => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`])) : [])
      const files = [...walk(`${dir}/static`), ...walk(`${dir}/server/app`).filter((f) => /\.(html|rsc|body|txt|xml)$/.test(f))]
      if (files.length < 20) fail(`Only ${files.length} files were found to look through`)
      // Beside the pages, what the site answers in words of its own.
      const said = await Promise.all(['/health', '/llms.txt', '/robots.txt', '/sitemap.xml', '/journal/feed.xml', '/manifest.webmanifest'].map(async (p) => [p, await (await fetch(base + p)).text()]))
      for (const [where, text] of [...files.map((f) => [f, fs.readFileSync(f, 'utf8')]), ...[...pages.values()].map((p) => [p.path, p.html]), ...said]) for (const [n, value] of Object.entries(secrets)) if (text.includes(value)) fail(`${where} contains ${n}`)
      note(`${files.length} files, ${pages.size} pages and ${said.length} other answers that browsers receive were searched for ${named.length} secrets: ${named.join(', ')}.`)
    } else note('Not looked for: the house’s secrets in what browsers receive. That needs their values, and is done before a version goes online.')
    note(`The headers of ${all.length} pages were compared with the ones decided on.`)
    note(`A stranger was refused ${read.length} times when reading and ${change.length} times when adding, changing or deleting: at ${lists.length} lists and ${settings.length} settings, with their earlier versions. The same at ${timed.length} calls that only the host may make.`)
  })

  const publicPaths = [...pages.values()].filter((p) => p.status === 200).map((p) => p.path)

  await check('bundle', 'JavaScript sent on first load, per page (budget 170 KB gzipped)', async ({ fail, note }) => {
    const scripts = (html: string) => [...new Set([...html.matchAll(/<script[^>]*>/g)].filter((m) => / src="/.test(m[0]) && !/nomodule/i.test(m[0])).map((m) => m[0].match(/ src="([^"]+)"/)![1]))]
    const read = async (s: string) => Buffer.from(await (await fetch(s.startsWith('http') ? s : base + s)).arrayBuffer())
    // The files have no telling names, so the admin's code is recognised by words that only it holds. The admin's own
    // page shows that they still do.
    const ofAdmin = /lexical|payload-preferences/i
    const own = await Promise.all(scripts(await (await fetch(base + '/admin/login')).text()).map(read))
    if (!own.some((b) => ofAdmin.test(b.toString('utf8')))) fail('The words by which the admin’s code is recognised are no longer in it, so nobody would notice it on a page')
    for (const path of publicPaths) {
      const srcs = scripts(pages.get(path)!.html), files = await Promise.all(srcs.map(read))
      const total = files.reduce((n, b) => n + gzipSync(b).length, 0)
      note(`${path}: ${(total / 1024).toFixed(1)} KB in ${srcs.length} files (the legacy-browser fallback script is not counted: current browsers never download it)`)
      if (total > JS_BUDGET) fail(`${path} sends ${(total / 1024).toFixed(1)} KB of JavaScript`)
      if (files.some((b) => ofAdmin.test(b.toString('utf8')))) fail(`${path} loads admin code`)
    }
  })

  const browsers: [string, BrowserType][] = [['Chromium', chromium], ['WebKit', webkit]]
  for (const [name, type] of browsers) {
    await check(`e2e-${name.toLowerCase()}`, `${name}: every page at ${WIDTHS.join(', ')} px`, async ({ fail, note, skip }) => {
      if (!fs.existsSync(type.executablePath())) return skip(`${name} is not installed on this machine. It runs in CI.`)
      const browser: Browser = name === 'Chromium' ? await openChromium() : withKey(closeWithCheck(await type.launch()))
      let n = 0
      for (const width of WIDTHS) {
        const ctx = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width < 1024, isMobile: name === 'Chromium' && width < 768 })
        const page = await ctx.newPage()
        const errors: string[] = []
        hear(page, errors)
        for (const path of [...publicPaths, '/no-such-page-here']) {
          errors.length = 0
          await page.goto(base + path, { waitUntil: 'load' })
          await page.waitForTimeout(350)
          n++
          const heads = await page.locator('h1').count(), small = await tooSmall(page)
          const real = errors.filter((e) => !(path === '/no-such-page-here' && /404/.test(e)))
          if (real.length) fail(`${path} @${width}: ${real.slice(0, 2).join(' | ')}`)
          const { cut } = await reading(page)
          if (cut.length) fail(`${path} @${width}: words are cut off: ${cut.slice(0, 3).join('; ')}`)
          if (heads !== 1) fail(`${path} @${width}: ${heads} h1 elements`)
          if (width < 1024 && small.length) fail(`${path} @${width}: touch targets under 44px: ${small.slice(0, 4).join(', ')}`)
        }
        // The menu opens, shows its links, and closes.
        await page.goto(base + '/', { waitUntil: 'load' })
        await page.waitForTimeout(300)
        await page.locator('[data-open="menu"]').first().click()
        await page.waitForTimeout(500)
        if (!(await page.evaluate(() => (document.getElementById('menu') as HTMLDialogElement).open))) fail(`@${width}: the menu did not open`)
        if (!(await page.evaluate(() => document.activeElement?.closest('dialog')?.id === 'menu'))) fail(`@${width}: focus did not move into the menu`)
        // Tabbing on past the last entry may leave the page for the browser's own bar (Safari does this), but never reaches the page behind the menu.
        for (let i = 0; i < 14; i++) {
          await page.keyboard.press('Tab')
          const stray = await page.evaluate(() => { const a = document.activeElement; return a && a !== document.body && a !== document.documentElement && a.closest('dialog')?.id !== 'menu' ? a.outerHTML.slice(0, 90) : null })
          if (stray) { fail(`@${width}: after ${i + 1} tabs the focus is behind the open menu, on ${stray}`); break }
        }
        await page.keyboard.press('Escape')
        await page.waitForTimeout(600)
        if (await page.evaluate(() => (document.getElementById('menu') as HTMLDialogElement).open)) fail(`@${width}: the menu did not close on Escape`)
        // The enquiry sheet opens from the button at the foot of a phone or in the header of a wide screen, refuses an empty form, accepts a good one, and closes.
        await page.locator(':is(.dock, header) [data-open="enquire"]:visible').first().click()
        await page.waitForTimeout(600)
        if (!(await page.evaluate(() => (document.getElementById('enquire') as HTMLDialogElement).open))) fail(`@${width}: the enquiry sheet did not open`)
        else {
          await page.locator('#enquire button[type="submit"]').click()
          if (await page.locator('#enquire .sent').isVisible()) fail(`@${width}: the sheet accepted an empty form`)
          // Never against a live site: staff would receive a request from nobody.
          if (opts.admin && (width === 390 || width === 1440)) {
            await page.fill('#enquire [name="name"]', `Sheet at ${width}`)
            // A number that cannot be dialled: the visitor is taken to the field, and it is marked.
            await page.fill('#enquire [name="phone"]', '12345678901234567')
            await page.locator('#enquire button[type="submit"]').click()
            await page.locator('#enquire label:has([name="phone"]) .wrong:not(:empty)').waitFor({ timeout: 8000 }).catch(() => fail(`@${width}: a wrong number in the sheet is not answered`))
            if (!(await page.evaluate(() => document.activeElement?.getAttribute('name') === 'phone' && document.activeElement.getAttribute('aria-invalid') === 'true'))) fail(`@${width}: the wrong field is neither marked nor reached`)
            await page.fill('#enquire [name="phone"]', '+91 90000 00000')
            await page.waitForTimeout(2200)
            await page.locator('#enquire button[type="submit"]').click()
            await page.locator('#enquire .sent').waitFor({ timeout: 8000 }).catch(() => fail(`@${width}: a good request sent from the sheet was not confirmed`))
            if (!(await page.evaluate(() => Boolean(document.activeElement?.closest('.sent'))))) fail(`@${width}: after a request is sent, the keyboard and the screen reader are not at the thanks`)
          }
          await page.keyboard.press('Escape')
          await page.waitForTimeout(600)
          if (await page.evaluate(() => (document.getElementById('enquire') as HTMLDialogElement).open)) fail(`@${width}: the enquiry sheet did not close`)
        }
        await ctx.close()
      }
      // Reading without JavaScript, and with reduced motion.
      for (const o of [{ javaScriptEnabled: false }, { reducedMotion: 'reduce' as const }]) {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, ...o })
        const page = await ctx.newPage()
        for (const path of publicPaths) {
          await page.goto(base + path)
          n++
          const how = 'javaScriptEnabled' in o ? 'without JavaScript' : 'with reduced motion'
          const { seen, heading, faded } = await reading(page)
          if (!heading) fail(`${path} shows no heading ${how}`)
          if (seen < 20) fail(`${path} has almost nothing to read ${how} (${seen} characters)`)
          if (faded.length) fail(`${path} keeps words hidden ${how}: ${faded.slice(0, 3).join(', ')}`)
        }
        await ctx.close()
      }
      // An unknown address must read properly even with JavaScript off: crawlers and assistants do not run it.
      {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, javaScriptEnabled: false })
        const page = await ctx.newPage()
        for (const path of ['/no-such-page-here', '/shop/no-such-piece', '/journal/no-such-article']) {
          const res = await page.goto(base + path)
          if (res?.status() !== 404) fail(`${path} returned ${res?.status()} instead of 404`)
          const { seen, heading } = await reading(page)
          if (!heading || seen < 20) fail(`${path} is blank without JavaScript`)
          if (!(await page.locator('html').getAttribute('lang'))) fail(`${path} has no language set without JavaScript`)
        }
        await ctx.close()
      }
      // Keyboard: the first Tab lands on the skip link, and what the keyboard reaches is in sight ("stopsInSight" below).
      const ctx = await browser.newContext({ viewport: { width: 1024, height: 800 } })
      const page = await ctx.newPage()
      await page.goto(base + '/')
      await page.keyboard.press('Tab')
      if ((await page.evaluate(() => document.activeElement?.className)) !== 'skip') fail('The first Tab does not reach “Skip to content”')
      await menuByKeys(page, base + '/', fail)
      await backCloses(page, base, fail)
      await goesOn(page, base, fail)
      await staysOpen(page, base + '/shop', fail)
      await comesUp(page, base + '/shop', fail)
      await byHand(page, base + '/shop', 'menu', 'header [data-open="menu"]', fail)
      await byHand(page, base + '/shop', 'enquire', '[data-open="enquire"]', fail)
      await goesOnBeneath(page, base + '/shop', fail)
      await placesWithin(page, base, fail)
      await staysWhileComing(page, base, fail)
      await noJump(base, fail)
      // How the pages look when nobody compares a picture: with the keyboard, with large letters, on paper. The rules are the same in both engines, so they are measured in one.
      if (name === 'Chromium') {
        for (const [look, paths] of [[stopsInSight, ['/contact']], [bigLetters, ['/']], [lowWindow, ['/', '/contact']], [onPaper, ['/']], [sheetCloses, ['/shop']], [oneForm, ['/contact']], [standsOut, ['/', '/contact', '/journal']], [staysPut, ['/', '/shop', '/contact']], [beneathHead, ['/', '/shop', '/journal', '/contact']], [oneWayHome, ['/shop', '/no-such-page-here']], [keptTogether, ['/contact']], [wholeWords, ['/', '/shop', '/journal', '/contact', '/no-such-page-here']]] as const)
          for (const path of paths) await look(page, base + path, (m) => fail(`${path}: ${m}`))
      }
      await ctx.close()
      await browser.close()
      note(`${n} page loads across ${WIDTHS.length} widths, plus no-JavaScript and reduced-motion passes; the menu (open, focus kept inside, Escape) and the enquiry sheet at every width; and the same with the keyboard alone.`)
    })
  }

  await check('a11y', 'Accessibility: axe on every page (WCAG 2.2 AA)', async ({ fail, note }) => {
    const browser = await openChromium()
    let n = 0
    for (const width of [390, 1440]) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 } })
      const page = await ctx.newPage()
      for (const path of [...publicPaths, '/no-such-page-here']) {
        await page.goto(base + path, { waitUntil: 'networkidle' })
        for (const m of await barriers(page)) fail(`${path} @${width}: ${m}`)
        n++
      }
      await ctx.close()
    }
    await browser.close()
    note(`${n} axe runs with no violations allowed.`)
  })

  await check('performance', 'Performance: Lighthouse, mobile, three runs per page, median', async (c) => {
    const { fail, note } = c
    // One page takes up to a hundred seconds. Of a large site one of every kind comes first, and then as many as there is time for.
    const { first, rest } = publicPaths.length > 12 ? measuredFirst(publicPaths) : { first: publicPaths, rest: [] }, from = Date.now(), over = (minutes: number) => () => Date.now() - from > minutes * 60_000
    const missed = await lighthouseBudgets(base, first, c, over(14), opts.trial)
    if (missed.length) fail(`This machine was too slow to measure one page of every kind: ${missed.join(', ')} ${missed.length === 1 ? 'is' : 'are'} missing`)
    // Two of the others at least, however long the first ones took. Otherwise a slow machine would never come to them.
    let others = 0
    const left = rest.length ? await lighthouseBudgets(base, rest, c, () => others++ >= 2 && over(16)(), opts.trial) : []
    if (left.length) note(`Not measured, for want of time: ${left.length} of ${publicPaths.length} pages, among them ${left.slice(0, 5).join(', ')}. One page of every kind was. Tomorrow others have their turn.`)
    if (opts.trial) note('Of what Lighthouse asks for search engines, only this was left out: whether they are let in. A trial address keeps them away.')
    note('How soon a finger is answered (INP) is measured by the check “answers”, because Lighthouse touches nothing. What real visitors get is told by the field after launch.')
  }, plan.limit * 4 / 3)

  if (opts.admin) {
    const admin = opts.admin
    await check('ai-switches', 'The AI settings never close the site to Google or Bing', async ({ fail, note }) => {
      const login = (await (await fetch(base + '/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(admin) })).json()) as { token?: string }
      const auth = { 'content-type': 'application/json', authorization: `JWT ${login.token}` }
      const set = (data: unknown) => fetch(base + '/api/globals/site-settings', { method: 'POST', headers: auth, body: JSON.stringify(data) })
      const group = (robots: string, agent: string) => robots.split(/\n\s*\n/).find((g) => new RegExp(`^User-Agent: ${agent}$`, 'im').test(g)) ?? ''
      await set({ aiCrawlers: false, aiTraining: false })
      const off = await until(async () => { const r = await (await fetch(base + '/robots.txt')).text(); return /^Disallow: \/$/m.test(group(r, 'OAI-SearchBot')) ? r : null }, 15000, 500)
      if (!off) fail('Turning the AI settings off did not close the site to AI agents')
      else {
        for (const engine of ['Googlebot', 'Bingbot', 'Applebot', 'DuckDuckBot']) if (/^Disallow: \/$/m.test(group(off, engine))) fail(`Turning the AI settings off closed the site to ${engine}`)
        for (const reader of ['GPTBot', '__usage_ai-training']) if (!/^Disallow: \/$/m.test(group(off, reader))) fail(`Turning training off left ${reader} admitted`)
        if (/^Disallow: \/$/m.test(group(off, '\\*'))) fail('Turning the AI settings off closed the site to everyone')
      }
      await set({ aiCrawlers: true, aiTraining: true })
      const open = async () => { const now = await (await fetch(base + '/robots.txt')).text(); return ['OAI-SearchBot', '__usage_ai-training'].every((reader) => !/^Disallow: \/$/m.test(group(now, reader))) }
      if (!(await until(open, 15000, 500))) fail('Turning the AI settings back on did not reopen the site')
      note('With both AI settings off: AI agents closed, Google, Bing, Apple and DuckDuckGo still open. Settings restored.')
    })

    await check('boutique', 'The Boutique: empty by default, and one published piece appears everywhere', async ({ fail, note }) => {
      const shop = await get(base, '/shop')
      if (shop.status !== 200) fail(`/shop returned ${shop.status} with no pieces`)
      if (!/data-empty="boutique"/.test(shop.html)) fail('/shop does not show its empty state')
      if (/no results|nothing found|0 items/i.test(text(shop.html))) fail('/shop shows a “no results” style message')
      if ((await sitemapPaths(base, site)).some((p) => p.startsWith('/shop/'))) fail('The sitemap lists a piece although none exists')
      for (const p of pages.values()) if (p.jsonld.some((j) => (j as { '@type'?: string })['@type'] === 'Product')) fail(`${p.path} emits Product data although no piece exists`)

      const login = await (await fetch(base + '/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(admin) })).json() as { token?: string }
      if (!login.token) return fail('Could not sign in to the test database')
      const auth = { 'content-type': 'application/json', authorization: `JWT ${login.token}` }
      const longName = 'Verification piece with an unusually long name that keeps going to test wrapping at the narrowest phone width'
      // Somebody asks for the address just before it exists: the worst moment for a list of addresses to be read.
      if ((await get(base, '/shop/verification-piece')).status !== 404) fail('A piece that does not exist yet is not answered with 404')
      const made = await (await fetch(base + '/api/pieces', { method: 'POST', headers: auth, body: JSON.stringify({ name: longName, slug: 'verification-piece', shortDescription: 'Exists only in the throwaway verification database.', _status: 'published' }) })).json() as { doc?: { id: number } }
      if (!made.doc) return fail('Could not create the test piece: ' + JSON.stringify(made).slice(0, 300))
      const t0 = Date.now()
      if (!(await until(async () => (await get(base, '/shop/verification-piece')).status === 200, 2500, 150))) fail('A piece that has just been published is still “not found” two and a half seconds later')
      const seen = await until(async () => /verification-piece/.test((await get(base, '/shop')).html), 20000, 500)
      if (!seen) fail('The published piece did not appear on /shop within 20 seconds')
      else note(`The piece appeared on /shop ${((Date.now() - t0) / 1000).toFixed(1)}s after publishing.`)
      if (!(await sitemapPaths(base, site)).includes('/shop/verification-piece') && !(await until(async () => (await sitemapPaths(base, site)).includes('/shop/verification-piece'), 20000, 500))) fail('The piece is not in the sitemap')
      const piece = await get(base, '/shop/verification-piece')
      if (piece.status !== 200) fail(`The piece page returned ${piece.status}`)
      const prod = piece.jsonld.find((j) => (j as { '@type'?: string })['@type'] === 'Product') as Record<string, unknown> | undefined
      if (prod) fail('The piece page has Product data though the piece has no price: a product without an offer is refused')
      const browser = await openChromium(); const pg = await (await browser.newContext({ viewport: { width: 360, height: 800 } })).newPage()
      for (const path of ['/shop', '/shop/verification-piece']) { await pg.goto(base + path); const { cut } = await reading(pg); if (cut.length) fail(`${path} cuts off words at 360px with a very long name: ${cut[0]}`) }
      await browser.close()

      // Changing its address must leave a one-hop redirect behind.
      await fetch(base + `/api/pieces/${made.doc.id}`, { method: 'PATCH', headers: auth, body: JSON.stringify({ slug: 'verification-piece-renamed', _status: 'published' }) })
      const r = await until(async () => { const x = await fetch(base + '/shop/verification-piece', { redirect: 'manual' }); return x.status === 301 && (x.headers.get('location') ?? '').endsWith('/shop/verification-piece-renamed') }, 45000, 1500)
      if (!r) fail('The old address of a renamed piece did not redirect in one hop within 45 seconds'); else note('Renaming the piece left a single 301 from its old address.')

      await fetch(base + `/api/pieces/${made.doc.id}`, { method: 'DELETE', headers: auth })
      const gone = await until(async () => /data-empty="boutique"/.test((await get(base, '/shop')).html), 20000, 500)
      if (!gone) fail('After deleting the piece, /shop did not return to its empty state'); else note('After deleting it, /shop returned to its empty state.')
      await sleep(200)
    })
  }
}
