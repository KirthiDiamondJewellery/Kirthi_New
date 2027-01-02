import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import http from 'node:http'
import { DEFAULT_BANNED } from '../../src/lib/bannedVocabulary'
import { lettersIn, secondStepCheck } from './door'
import { aside, check } from './lib'
import { papersCheck, type Stores } from './papers'
import { siteChecks, WIDTHS } from './site'

/**
 * The test of the checks. A copy of the running site is served with faults put into it on purpose, and each check has to
 * notice every one of them and name it. A check that stays quiet here would stay quiet about the real thing too.
 */
type Answer = { status: number; headers: http.IncomingHttpHeaders; body: Buffer; range?: string }
export type Fault = { what: string; at: string | RegExp; says: RegExp; change: (a: Answer, agent: string, method: string) => void }

/** A fault that finds nothing to change has gone out of date, and says so instead of pretending. */
export const swap = (from: string | RegExp, to: string) => (a: Answer) => {
  const before = a.body.toString('utf8'), after = before.replace(from, to)
  if (after === before) throw new Error(`there is no ${from} to change`)
  a.body = Buffer.from(after)
}
/** A film handed out as a phone asks for it, piece by piece, so that the check gets as far as its table. */
const inPieces = (file: string) => (a: Answer) => {
  const film = readFileSync(file), [from, to] = (a.range?.match(/\d+/g) ?? [0, film.length - 1]).map(Number)
  a.status = 206; a.body = film.subarray(from, to + 1)
  a.headers['content-type'] = 'video/mp4'; a.headers['content-range'] = `bytes ${from}-${from + a.body.length - 1}/${film.length}`
}
/** At the end of the page, where React leaves strange elements alone. Inside the page it would tidy them away. */
const add = (html: string) => swap('</body>', html.replaceAll('$', '$$$$') + '</body>')
const answer = (status: number) => (a: Answer) => { a.status = status }
export const script = (code: string) => add(`<script>${code}</script>`)
export const style = (rules: string) => add(`<style>${rules}</style>`)
const data = (json: object) => add(`<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...json })}</script>`)
const ANY = /^\/(shop|journal|contact)?$/
/** Words that stand on the home page, and so in a file of the build. They play the part of a secret there. */
const IN_THE_BUILD = 'Celebrated craftsmanship'
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

/** The key for a phone as the page has just shown it, so that it can be put where it must never stand. */
let shown = ''

const faults = (site: string, secret: string, store: Stores): [string, Fault[]][] => [
  ['crawl', [
    { what: 'a page without a title', at: '/contact', says: /\/contact has no title/, change: swap(/<title>[^<]*<\/title>/, '') },
    { what: 'two pages with one title', at: /^\/(shop|journal)$/, says: /share the title “Twice”/, change: swap(/<title>[^<]*<\/title>/, '<title>Twice</title>') },
    { what: 'a page without a description', at: '/contact', says: /\/contact has no description/, change: swap(/<meta name="description"[^>]*>/, '') },
    { what: 'a page that names another address as its own', at: '/shop', says: /\/shop canonical is https:\/\/example\.com/, change: swap(/<link rel="canonical" href="[^"]*"/, '<link rel="canonical" href="https://example.com/shop"') },
    { what: 'a second main heading', at: '/', says: /^FAIL: \/ has 2 h1/, change: add('<h1>Twice</h1>') },
    { what: 'a page missing from the sitemap', at: '/sitemap.xml', says: /\/journal is not in the sitemap/, change: swap(/<url>\s*<loc>[^<]*\/journal<\/loc>[\s\S]*?<\/url>/, '') },
    { what: 'a page in the sitemap that nothing links to', at: '/sitemap.xml', says: /\/nobody-links-here is in the sitemap/, change: swap('</urlset>', `<url><loc>${site}/nobody-links-here</loc></url></urlset>`) },
    { what: 'a link to a page that is gone', at: '/', says: /\/gone-for-good returned 404/, change: add('<a href="/gone-for-good">Gone</a>') },
    { what: 'a link to an address that leads elsewhere', at: '/journal', says: /\/Shop is linked internally but redirects/, change: add('<a href="/Shop">Shop</a>') },
    { what: 'a page without a sharing image', at: '/contact', says: /1 page\(s\) have no sharing image/, change: swap(/<meta property="og:image" content="[^"]*"/, '<meta') },
    { what: 'a link to a page that is gone, written in full', at: '/shop', says: /\/gone-in-full returned 404/, change: add(`<a href="${site}/gone-in-full">Gone</a>`) },
    { what: 'a link to a paper that is gone', at: '/journal', says: /\/journal links to the file \/papers\/gone\.pdf, which returned 404/, change: add('<a href="/papers/gone.pdf">The paper</a>') },
    { what: 'a page older than the site', at: '/sitemap.xml', says: /last changed on “1970-01-01/, change: swap('</urlset>', `<url><loc>${site}/shop</loc><lastmod>1970-01-01T00:00:00.000Z</lastmod></url></urlset>`) },
  ]],
  ['addresses', [
    { what: 'a second copy of a page under capitals', at: '/Shop/', says: /\/Shop\/ should 301/, change: answer(200) },
    { what: 'an old Boutique address that no longer leads on', at: '/shop?product=anything', says: /\/shop\?product=… should 301/, change: answer(200) },
    { what: 'an unknown address that says all is well', at: '/no-such-page-here', says: /unknown address should return 404, got 200/, change: answer(200) },
  ]],
  ['discoverability', [
    { what: 'an assistant that robots.txt forgets', at: '/robots.txt', says: /does not name GPTBot/, change: swap(/User-Agent: GPTBot/i, 'User-Agent: Nobody') },
    { what: 'a robots.txt that turns search engines away', at: '/robots.txt', says: /does not admit ordinary search engines/, change: swap(/(User-Agent: \*\n)Allow: \/\n/i, '$1Disallow: /\n') },
    { what: 'a summary for assistants without its facts', at: '/llms.txt', says: /no “Facts” section/, change: swap('## Facts', '## Fiction') },
    { what: 'a summary for assistants that forgets a page', at: '/llms.txt', says: /llms\.txt does not list \/contact/, change: swap(/^.*\/contact\).*$/m, '') },
    { what: 'a Journal feed that is down', at: '/journal/feed.xml', says: /feed is missing/, change: answer(500) },
    { what: 'a sharing image of the wrong size', at: '/share.png', says: /sharing image is 1×1/, change: (a) => { a.body = PIXEL } },
    { what: 'a page whose own sharing image is gone', at: '/contact', says: /sharing image of \/contact does not load \(404\)/, change: swap(/<meta property="og:image" content="[^"]*"/, `<meta property="og:image" content="${site}/gone-share.png"`) },
    { what: 'a sharing image too heavy for a message', at: '/share.png', says: /is shared with a picture of \d+ KB, and WhatsApp takes 600/, change: (a) => { a.body = Buffer.concat([a.body, randomBytes(700_000)]) } },
    { what: 'an icon that is gone', at: '/icon-192.png', says: /\/icon-192\.png is missing/, change: answer(404) },
    { what: 'a house without its founding year', at: ANY, says: /no founding date/, change: swap(/"foundingDate":"[^"]*",?/, '') },
  ]],
  ['crawlers', [
    { what: 'a page that shows an assistant less than a person', at: '/shop', says: /GPTBot gets a different page/, change: (a, agent) => { if (agent.includes('GPTBot')) swap(/<main[\s\S]*<\/main>/, '<main><h1>The Boutique</h1><p>One two three four five six seven eight.</p></main>')(a) } },
    { what: 'a page that tells Bing to stay away', at: '/journal', says: /tells Bingbot not to index it \(header\)/, change: (a, agent) => { if (agent.includes('Bingbot')) a.headers['x-robots-tag'] = 'noindex' } },
    { what: 'a page that tells Google alone to stay away', at: '/contact', says: /\/contact tells Googlebot not to index it \(meta tag\)/, change: (a, agent) => { if (agent.includes('Googlebot')) add('<meta name="googlebot" content="none">')(a) } },
    { what: 'an assistant that is refused', at: '/contact', says: /PerplexityBot gets 403 for \/contact/, change: (a, agent) => { if (agent.includes('PerplexityBot')) a.status = 403 } },
    { what: 'a robots.txt that closes the Boutique to one assistant', at: '/robots.txt', says: /turns ClaudeBot away from \/shop/, change: swap(/(User-Agent: ClaudeBot\n)/i, '$1Disallow: /shop\n') },
  ]],
  ['crawlers', [
    { what: 'a home page that asks Bing not to list it', at: '/', says: /The home page tells search engines to stay away/, change: add('<meta name="bingbot" content="noindex">') },
    { what: 'two parts of a link that only the styles keep apart', at: '/journal', says: /\/journal: whoever reads it without its styles runs these together: “The Boutique” and “Finished pieces”/, change: add('<a href="/shop"><span>The Boutique</span><span>Finished pieces</span></a>') },
  ]],
  ['media-rules', [
    { what: 'a photograph without words', at: '/shop', says: /\/shop: a photograph \(silent\.webp\) has no words/, change: add('<img alt="" src="/api/media/file/silent.webp">') },
    { what: 'a film without words', at: '/journal', says: /\/journal: a film \(silent\.mp4\) has no words/, change: add('<video src="/api/media/file/silent.mp4"></video>') },
    { what: 'a photograph that is gone, made smaller by the image service', at: '/contact', says: /\/contact shows two words\.webp, which does not open \(40[34]\)/, change: add('<img alt="A ring" src="/_next/image?url=%2Fapi%2Fmedia%2Ffile%2Ftwo%2520words.webp&amp;w=640&amp;q=75">') },
    { what: 'a photograph for which there is only an empty answer', at: '/shop', says: /\/shop shows empty\.webp, which does not open \(204, empty\)/, change: add('<img alt="A ring" src="/api/media/file/empty.webp">') },
    { what: '', at: '/api/media/file/empty.webp', says: /./, change: (a) => { a.status = 204; a.body = Buffer.alloc(0) } },
    { what: 'a film that no iPhone can play', at: '/contact', says: /\/contact: the film whole\.mp4 is not handed out in the pieces/, change: add('<video aria-label="The bench" src="/api/media/file/whole.mp4"></video>') },
    { what: '', at: '/api/media/file/whole.mp4', says: /./, change: (a) => { a.status = 200; a.headers['content-type'] = 'video/mp4'; a.body = randomBytes(900) } },
    { what: 'captions of a film that are gone', at: '/journal', says: /\/journal: the captions of a film do not open \(40[34]\)/, change: add('<video aria-label="The bench" src="/api/media/file/whole.mp4"><track kind="captions" src="/api/media/captions/99999999?of=1"></video>') },
    { what: 'a first photograph that a phone waits for too long', at: '/journal', says: /\/journal: its first photograph weighs 205 KB on a phone, over 200/, change: add('<img alt="A ring" src="/api/media/file/heavy.webp" fetchpriority="high" srcset="/_next/image?url=%2Fapi%2Fmedia%2Ffile%2Fheavy.webp&amp;w=640&amp;q=75 640w, /_next/image?url=%2Fapi%2Fmedia%2Ffile%2Fheavy.webp&amp;w=1200&amp;q=75 1200w, /_next/image?url=%2Fapi%2Fmedia%2Ffile%2Fheavy.webp&amp;w=1920&amp;q=75 1920w">') },
    { what: '', at: '/_next/image?url=%2Fapi%2Fmedia%2Ffile%2Fheavy.webp&w=1200&q=75', says: /./, change: (a) => { a.status = 200; a.headers['content-type'] = 'image/avif'; a.body = randomBytes(205 * 1024) } },
    { what: 'a photograph the library does not know', at: '/', says: /\/ shows stranger\.webp, which is not in the library/, change: add('<img alt="A ring" src="/api/media/file/stranger.webp">') },
    { what: 'a film with its place', at: '/journal', says: /\/journal shows placed\.mp4, a film that says where it was taken/, change: add('<video src="/api/media/file/placed.mp4" aria-label="A ring"></video>') },
    { what: '', at: '/api/media/file/placed.mp4', says: /./, change: inPieces('tests/films/table-first.mp4') },
    { what: 'a photograph nobody has said where it is from', at: '/api/media?limit=0&depth=0', says: /shows silent\.webp: .*source/i, change: (a) => { a.body = Buffer.from(JSON.stringify({ docs: [{ filename: 'silent.webp', mimeType: 'image/webp', alt: 'A ring', provenance: 'original' }] })) } },
  ]],
  ['structured-data', [
    { what: 'data for search engines that cannot be read', at: '/shop', says: /\/shop: a JSON-LD block is not valid JSON/, change: swap('<script type="application/ld+json">', '<script type="application/ld+json">{') },
    { what: 'a house with two names', at: '/contact', says: /Organization details differ/, change: data({ '@type': 'Organization', name: 'Another house', url: site }) },
    { what: 'a kind of data nobody decided on', at: '/journal', says: /unexpected type AggregateRating/, change: data({ '@type': 'AggregateRating' }) },
    { what: 'a piece with stars nobody gave', at: '/journal', says: /Product carries a rating/, change: data({ '@type': 'Product', name: 'x', url: site, aggregateRating: { ratingValue: 5 } }) },
    { what: 'a piece offered at no price', at: '/journal', says: /Product, offers, price is “0”, and has to be a number above nothing/, change: data({ '@type': 'Product', name: 'x', url: site, image: `${site}/logo.png`, offers: { '@type': 'Offer', price: 0, priceCurrency: 'INR', url: site } }) },
    { what: 'a piece without an offer, which Google refuses', at: '/shop', says: /\/shop: Product is missing offers/, change: data({ '@type': 'Product', name: 'x', url: `${site}/shop`, image: `${site}/logo.png` }) },
    { what: 'a word that schema.org does not know', at: '/contact', says: /schema\.org knows no “colour” of a Person/, change: data({ '@type': 'Person', name: 'x', colour: 'gold' }) },
    { what: 'a thing in the wrong place', at: '/contact', says: /Person, worksFor is a WebSite, and has to be Organization/, change: data({ '@type': 'Person', name: 'x', worksFor: { '@type': 'WebSite', name: 'x', url: site } }) },
    { what: 'a film whose day has no time zone', at: '/contact', says: /uploadDate is “2026-12-01T10:00”/, change: data({ '@type': 'VideoObject', name: 'x', thumbnailUrl: `${site}/logo.png`, uploadDate: '2026-12-01T10:00' }) },
    { what: 'a picture named by half an address', at: '/contact', says: /thumbnailUrl is “\/logo\.png”, and has to be a whole address/, change: data({ '@type': 'VideoObject', name: 'y', thumbnailUrl: '/logo.png', uploadDate: '2026-12-01T10:00:00Z' }) },
    { what: 'a picture for search engines that is gone', at: '/contact', says: /the data name \/gone-picture\.jpg, which returned 404/, change: data({ '@type': 'Person', name: 'x', image: `${site}/gone-picture.jpg` }) },
    { what: 'data about somebody whom no page describes', at: '/contact', says: /the data speak of .*#nobody, which no page describes/, change: data({ '@type': 'Person', name: 'x', worksFor: { '@id': `${site}/#nobody` } }) },
    { what: 'crumbs that are numbered wrongly', at: '/contact', says: /its rows are numbered 1, 3/, change: data({ '@type': 'BreadcrumbList', itemListElement: [1, 3].map((position) => ({ '@type': 'ListItem', position, name: 'x', item: site })) }) },
    { what: 'a list that says it is another page', at: '/journal', says: /CollectionPage says its page is .*\/elsewhere/, change: data({ '@type': 'CollectionPage', name: 'x', url: `${site}/elsewhere`, mainEntity: { '@type': 'ItemList', itemListElement: [{ '@type': 'ListItem', position: 1, url: `${site}/shop` }] } }) },
    { what: '', at: '/shop', says: /./, change: add('<address><strong>Test boutique</strong> <span>1 Test Road, Kochi</span> <a href="tel:+919847000001">+91 98470 00001</a></address>') },
    { what: 'a boutique with two addresses', at: '/journal', says: /the address of test boutique is “[12] test road kochi”, and at/, change: add('<address><strong>Test boutique</strong> <span>2 Test Road, Kochi</span> <a href="tel:+919847000001">+91 98470 00001</a></address>') },
    { what: 'a number that calls somebody else', at: '/journal', says: /“91 98470 00003” calls \+919847000002/, change: add('<a href="tel:+919847000002">+91 98470 00003</a>') },
    { what: 'a boutique whose data name another number', at: '/journal', says: /in the data the number of test boutique is \+919847000009/, change: data({ '@type': 'JewelryStore', name: 'Test boutique', url: `${site}/journal`, telephone: '+919847000009', address: { '@type': 'PostalAddress', streetAddress: '1 Test Road', addressLocality: 'Kochi', addressCountry: 'IN' } }) },
  ]],
  ['content-rules', [
    { what: 'an exclamation mark', at: '/shop', says: /\/shop contains “!”/, change: add('<p>Welcome!</p>') },
    { what: 'text that only fills a space', at: '/journal', says: /\/journal contains “Lorem ipsum”/, change: add('<p>Lorem ipsum</p>') },
    { what: 'a word the house does not use', at: '/contact', says: new RegExp(`/contact uses “${DEFAULT_BANNED[0]}”`), change: add(`<p>${DEFAULT_BANNED[0]}</p>`) },
    { what: 'a gap that somebody still has to fill in', at: '/shop', says: /\/shop has a gap that nobody has filled in: \[number of days\]/, change: add('<p>It is ready within [number of days].</p>') },
    { what: 'a picture loaded from somewhere else', at: '/', says: /loads or links https:\/\/example\.com\/pixel/, change: add('<img src="https://example.com/pixel.gif">') },
    { what: 'a long number that an iPhone would call', at: '/shop', says: /\/shop lets an iPhone make a link to call/, change: swap(/<meta name="format-detection"[^>]*>/, '') },
  ]],
  ['outside', [
    { what: 'a film that asks YouTube before anybody has tapped on it', at: '/journal', says: /\/journal asks https:\/\/www\.youtube-nocookie\.com\/embed\/planted/, change: script('{const f=document.createElement("iframe");f.src="https://www.youtube-nocookie.com/embed/planted";document.body.append(f)}') },
    { what: 'a map that comes as soon as somebody reads that far', at: '/contact', says: /\/contact asks https:\/\/www\.google\.com\/maps\/embed/, change: script('addEventListener("scroll",()=>{const f=document.createElement("iframe");f.src="https://www.google.com/maps/embed?pb=planted";document.body.append(f)},{once:true})') },
    { what: 'a page that greets another website in advance', at: '/shop', says: /\/shop greets https:\/\/player\.vimeo\.com\/ in advance/, change: swap('</head>', '<link rel="preconnect" href="https://player.vimeo.com"></head>') },
  ]],
  ['security', [
    { what: 'a security policy that lets any website into a frame', at: '/contact', says: /\/contact: the security policy is not the one that was decided on, and lets something in from outside/, change: (a) => { a.headers['content-security-policy'] = String(a.headers['content-security-policy']).replace('frame-src', 'frame-src https:') } },
    { what: 'a missing security header', at: '/', says: /missing the referrer-policy header/, change: (a) => { delete a.headers['referrer-policy'] } },
    { what: 'a security policy with a hole', at: '/', says: /lets something in from outside/, change: (a) => { a.headers['content-security-policy'] += '; img-src https://example.com' } },
    { what: 'a server that names its software', at: '/', says: /announces what it runs on/, change: (a) => { a.headers['x-powered-by'] = 'Next.js' } },
    { what: 'a page that Chrome fetches twice', at: '/shop', says: /\/shop makes Chrome fetch it twice/, change: (a) => { a.headers['critical-ch'] = 'Sec-CH-Prefers-Color-Scheme' } },
    { what: 'a call by the clock that the site does not know', at: '/housekeeping', says: /\/housekeeping, which the host calls by the clock, answers a stranger with 404/, change: answer(404) },
    { what: 'requests of customers that anybody can read', at: '/api/enquiries', says: /\/api\/enquiries answers a stranger with 200/, change: answer(200) },
    { what: 'an owner’s account that anybody can make', at: '/api/users/first-register', says: /write to \/api\/users\/first-register/, change: answer(200) },
    { what: 'a second step that anybody can take off somebody’s account', at: '/api/users/1/second-step/take-off', says: /write to \/api\/users\/1\/second-step\/take-off/, change: answer(200) },
    { what: 'a key inside a page', at: '/contact', says: /\/contact contains PAYLOAD_SECRET/, change: add(`<!-- ${secret} -->`) },
    { what: 'an image service that works for strangers', at: /^\/_next\/image\?url=https%3A%2F%2Fexample\.com/, says: /converts a picture from another site/, change: answer(200) },
    { what: 'a page, not the first one, without a header', at: '/shop', says: /^FAIL: \/shop is missing the permissions-policy header/, change: (a) => { delete a.headers['permissions-policy'] } },
    { what: 'a security policy that has lost a line', at: '/journal', says: /^FAIL: \/journal: the security policy is not the one that was decided on: /, change: (a) => { a.headers['content-security-policy'] = String(a.headers['content-security-policy']).replace("; object-src 'none'", '') } },
    { what: 'the page for what is not there without a header', at: '/no-such-page-here', says: /\/no-such-page-here is missing the x-frame-options header/, change: (a) => { delete a.headers['x-frame-options'] } },
    { what: 'settings that anybody can read', at: '/api/globals/navigation', says: /\/api\/globals\/navigation answers a stranger with 200/, change: answer(200) },
    { what: 'earlier versions that anybody can read', at: '/api/pages/versions', says: /\/api\/pages\/versions answers a stranger with 200/, change: answer(200) },
    { what: 'a list that anybody can add to', at: '/api/journal', says: /A stranger who sends POST to \/api\/journal is not turned away but answered with 201/, change: (a, _, method) => { if (method === 'POST') a.status = 201 } },
    { what: 'a stranger who gets as far as asking whether an entry is there', at: '/api/media/999999999', says: /A stranger who sends DELETE to \/api\/media\/999999999 is not turned away but answered with 404/, change: (a, _, method) => { if (method === 'DELETE') a.status = 404 } },
    { what: 'a look for a person that anybody can make', at: '/api/enquiries/look', says: /A stranger who sends POST to \/api\/enquiries\/look is not turned away but answered with 200/, change: answer(200) },
    { what: 'a key in what the site says of its health', at: '/health', says: /\/health contains PAYLOAD_SECRET/, change: (a) => { a.body = Buffer.concat([a.body, Buffer.from(secret)]) } },
    { what: 'a key in a file of the build', at: '/shop', says: /\.next\/server\/app\/index\.html contains PLANTED_TOKEN/, change: () => {} },
  ]],
  ['papers', [
    { what: 'a paper handed to a stranger', at: /^\/api\/documents\/file\//, says: /A stranger can open a signed paper \(200\)/, change: answer(200) },
    { what: 'a paper in the open store', at: '/api/documents', says: /A signed paper lies in the open store: locked\//, change: (a, _, method) => { if (method === 'POST') for (const [place, f] of store.locked) store.files.set(place, f) } },
  ]],
  ['second-step', [
    { what: 'a password that signs in by itself', at: '/api/users/login', says: /The password alone is answered with 202 \{"token"/, change: (a) => { if (a.status === 202) swap('{', '{"token":"planted",')(a) } },
    { what: 'a pass that a script can read', at: '/api/users/login', says: /A script in the page can read the pass/, change: (a) => { if (a.status === 202) a.headers['set-cookie'] = a.headers['set-cookie']!.map((c) => c.replace(/; HttpOnly[^;]*/i, '')) } },
    { what: 'a pass that opens a list', at: '/api/enquiries', says: /\/api\/enquiries answers whoever has only the password with 200/, change: answer(200) },
    { what: 'a page with the key that a browser may keep', at: '/admin/second-step', says: /The page that shows the key may be kept: public/, change: (a) => { shown = lettersIn(a.body.toString('utf8')) ?? shown; a.headers['cache-control'] = 'public, max-age=600' } },
    { what: 'a page for the code that a stranger is shown', at: '/admin/second-step', says: /A stranger is shown the page for the code/, change: add('<p>An owner can take the second step off your account.</p>') },
    { what: 'a pass that counts again once nothing is set up any more', at: '/admin/second-step', says: /a pass that was used opens the set-up once more/, change: add(`<a href="otpauth://totp/planted?secret=${'A'.repeat(32)}">Planted</a>`) },
    { what: 'a set-up that a stranger can finish', at: '/api/users/second-step/set-up', says: /A stranger can set up a second step/, change: (a) => { if (a.status === 403) a.status = 200 } },
    { what: 'a code that counts twice', at: '/api/users/second-step', says: /A code that was used counts a second time/, change: (a) => { if (a.status === 401) a.status = 200 } },
    { what: 'a key that the site goes on telling', at: '/api/users', says: /\/api\/users gives away the key of a phone/, change: (a) => { a.body = Buffer.concat([a.body, Buffer.from(` ${shown}`)]) } },
    { what: 'a record of changes that forgets who opened a request', at: /^\/api\/audit-log\?where.*document/, says: /leaves 0 lines in the record/, change: (a) => { if (a.body.includes('"opened"')) swap(/"opened"/g, '"updated"')(a) } },
    { what: 'a record of changes that forgets who read the list of requests', at: /^\/api\/audit-log\?where.*list%20opened/, says: /Whoever reads the list of requests, with its names and numbers, leaves no line/, change: (a) => { a.body = Buffer.from('{"docs":[]}') } },
    { what: 'a record of changes that forgets who signed in', at: '/api/audit-log?limit=100', says: /does not say “signed in: a phone with Android”/, change: swap(/"signed in"/g, '"updated"') },
  ]],
  ['bundle', [
    { what: 'too much JavaScript', at: '/', says: /^FAIL: \/ sends/, change: add('<script src="/planted/heavy.js"></script>') },
    { what: 'code of the admin sent to visitors', at: '/shop', says: /\/shop loads admin code/, change: add('<script src="/planted/admin.js"></script>') },
    { what: '', at: '/planted/heavy.js', says: /./, change: (a) => { a.status = 200; a.body = Buffer.from(randomBytes(90_000).toString('base64')) } },
    { what: '', at: '/planted/admin.js', says: /./, change: (a) => { a.status = 200; a.body = Buffer.from('fetch("/api/payload-preferences/nav")') } },
  ]],
  ['e2e-chromium', [
    { what: 'words that run out of the page', at: '/shop', says: /\/shop @390: words are cut off: something is \d+ wide.*“A long line/, change: add('<div style="white-space:nowrap">A long line that does not break and runs on beyond the edge of the phone</div>') },
    { what: 'a button too small for a finger', at: '/journal', says: /\/journal @390: touch targets under 44px/, change: add('<button style="all:unset;height:20px;display:block">Small</button>') },
    { what: 'a fault in the page’s own code', at: '/contact', says: /\/contact @390: .*planted/, change: script('console.error("planted")') },
    { what: 'a menu that does not open', at: '/', says: /the menu did not open/, change: script('addEventListener("click",(e)=>{if(e.target.closest("[data-open=menu]"))e.stopImmediatePropagation()},true)') },
    { what: 'a form that takes an empty request', at: '/', says: /accepted an empty form/, change: script('addEventListener("click",(e)=>{if(e.target.closest("#enquire [type=submit]"))document.querySelector("#enquire .sent").hidden=false},true)') },
    { what: 'a page that is blank without JavaScript', at: '/shop', says: /\/shop has almost nothing to read without JavaScript/, change: add('<noscript><style>main{display:none}</style></noscript>') },
    { what: 'an enquiry sheet that stands there at once', at: '/shop', says: /the enquiry sheet does not come up, it stands there at once/, change: style('dialog.sheet .panel{transition:none!important}') },
    { what: 'a page that stays where the keyboard of an iPhone has pushed it', at: '/shop', says: /after the enquiry sheet the page stands at 300 instead of 40/, change: script('{const to=window.scrollTo;window.scrollTo=(...a)=>{if(typeof a[0]==="number")to.apply(window,a)}}') },
    { what: 'words that wait for an effect which reduced motion switches off', at: '/journal', says: /\/journal keeps words hidden with reduced motion/, change: add('<style>@media (prefers-reduced-motion:reduce){main p{opacity:0}}</style>') },
  ]],
  ['e2e-chromium', [
    { what: 'a menu that lets the keyboard escape behind it', at: '/', says: /the focus is behind the open menu/, change: script('addEventListener("keydown",(e)=>{const m=document.getElementById("menu");if(e.key==="Tab"&&m.open){m.close();m.setAttribute("open","");document.querySelector("header a").focus();e.preventDefault()}},true)') },
    { what: 'something before the way past the menu', at: '/', says: /does not reach “Skip to content”/, change: script('addEventListener("keydown",(e)=>{if(e.key==="Tab"&&!document.querySelector("dialog[open]")){document.querySelector("header a").focus();e.preventDefault()}},true)') },
    { what: 'a link the keyboard reaches beneath the bar', at: '/contact', says: /\/contact: .* key stops at “.*”, which lies beneath/, change: style('html{scroll-padding:0!important}.bar.top{height:220px!important}') },
    { what: 'a bar without room for large letters', at: '/', says: /\/: .*with large letters “.*” on the page/, change: style('.wordmark{white-space:nowrap;flex:none!important}') },
    { what: 'a headline that breaks a word in two on the narrowest phones', at: '/', says: /\/: at 280 px these words are broken in two: craftsmanship\./, change: style('@media(max-width:899px){h1{font-size:46px!important}}') },
    { what: 'bars that stay at both edges of a phone on its side', at: '/', says: /\/: at 844×340 the bars at the edges keep \d+ px of it/, change: style('@media(max-height:420px){.bar.top,.dock{position:sticky!important}}') },
    { what: 'a bar that is printed on every sheet', at: '/', says: /\/: printed, header\.bar top stands on every sheet/, change: style('@media print{.bar.top{position:sticky!important}}') },
    { what: 'a panel that does not say how to close it', at: '/shop', says: /\/shop: at 1180 px no word says how to close/, change: style('.sheet-grip span{display:none!important}') },
    { what: 'the ring of the keyboard after a tap', at: '/shop', says: /after a tap that opens “menu”, the ring of the keyboard lies round/, change: script('{const h=document.documentElement;new MutationObserver(()=>h.removeAttribute("data-touched")).observe(h,{attributeFilter:["data-touched"]})}') },
    { what: 'a menu that ends pale beneath the bar of an iPhone', at: '/shop', says: /beneath the bar of an iPhone “menu” ends in the colour of the page/, change: style('.menu-edge{position:static!important}') },
    { what: 'a page that shows through beneath the sheet, above the keyboard of an iPhone', at: '/shop', says: /at 1180×820, the page shows through beneath the enquiry sheet/, change: style('@media(min-width:900px){.beneath{display:none!important}}') },
    { what: 'a strip beneath the sheet that stays behind when a phone pushes the page', at: '/shop', says: /at 390×700, pushed up by a phone, the page shows through/, change: script('addEventListener("scroll",(e)=>e.stopImmediatePropagation(),true)') },
    { what: 'a way back to a place within a page that shows another page', at: '/shop', says: /after “Skip to content”, the way back changes the address/, change: script('addEventListener("hashchange",(e)=>e.stopImmediatePropagation(),true)') },
    { what: 'an enquiry sheet that the browser can push about', at: '/shop', says: /the browser scrolls the window of the enquiry sheet by \d+ px/, change: style('dialog.sheet{overflow:auto!important}') },
    { what: 'an enquiry sheet that ends too high', at: '/shop', says: /at 390×640 the enquiry sheet ends 43 px above the lower edge/, change: style('dialog.sheet{bottom:43px!important}') },
    { what: 'a window that shuts by itself the second time', at: '/shop', says: /the enquiry sheet shuts by itself/, change: script('{const d=document.getElementById("enquire");let n=0;new MutationObserver(()=>{if(d.open&&++n>1)setTimeout(()=>d.close(),300)}).observe(d,{attributeFilter:["open"]})}') },
    { what: 'a button that opens a second copy of the form', at: '/contact', says: /\/contact: at 390 px a button opens a second copy/, change: style('.dock{display:flex!important}') },
    { what: 'a field whose edge cannot be seen', at: '/contact', says: /\/contact: .*the edge 1\./, change: style('main input{border-color:#c3ced2!important}') },
    { what: 'a line right beneath a dark head', at: '/journal', says: /\/journal: at 390 px a line stands 0 px beneath/, change: style('.page-head+*{border-top:1px solid!important}') },
    { what: 'a number parted from what belongs to it', at: '/contact', says: /\/contact: at 320 px a number is parted from what belongs to it/, change: add('<p style="max-width:9ch">Open from 10:00 to 19:00</p>') },
    { what: 'two ways home, one beneath the other', at: '/no-such-page-here', says: /\/no-such-page-here: the page offers 2 ways home/, change: style('.back-home{display:flex!important}') },
  ]],
  ['a11y', [
    { what: 'a picture nobody described', at: '/shop', says: /\/shop @390: image-alt/, change: add('<img src="/logo.png" width="60" height="60">') },
    { what: 'words too pale to read', at: '/journal', says: /\/journal @390: color-contrast/, change: add('<p style="color:#ccc;background:#fff;opacity:1">Too pale to read</p>') },
  ]],
]

/** What the checks must notice at an address of the host, where the complete site stands and has to stay out of every search. */
const AWAY: Fault = { what: '', at: /./, says: /./, change: (a) => { a.headers['x-robots-tag'] = 'noindex' } }
const onTrial: Fault[] = [AWAY, { what: 'a page of a trial address that search engines may list', at: '/contact', says: /\/contact lets Googlebot list it, although this is a trial address/, change: (a) => { delete a.headers['x-robots-tag'] } }]

/** The site as it is, passed on word for word except where a fault belongs. */
async function copyWith(origin: string, list: Fault[], trouble: Set<string>) {
  const { host, hostname, port } = new URL(origin)
  const server = http.createServer((req, res) => {
    const own = req.headers.host?.startsWith('localhost')
    // Always the whole page: “nothing has changed since you last asked” would leave no page to put a fault into.
    const asked = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !k.startsWith('if-')))
    const ask = http.request({ hostname, port, path: req.url, method: req.method, headers: { ...asked, host: own ? host : req.headers.host, 'accept-encoding': 'identity' } }, (r) => {
      const parts: Buffer[] = []
      r.on('data', (d) => parts.push(d)).on('end', () => {
        const a: Answer = { status: r.statusCode ?? 502, headers: { ...r.headers }, body: Buffer.concat(parts), range: req.headers.range }
        for (const f of list) if (typeof f.at === 'string' ? f.at === req.url : f.at.test(req.url ?? '')) try { f.change(a, String(req.headers['user-agent'] ?? ''), req.method ?? '') } catch (e) { trouble.add(`${f.what || f.at}: ${(e as Error).message}`) }
        delete a.headers['transfer-encoding']; delete a.headers['content-encoding']
        a.headers['content-length'] = String(a.body.length)
        res.writeHead(a.status, a.headers).end(req.method === 'HEAD' ? undefined : a.body)
      })
    })
    ask.on('error', () => res.writeHead(502).end())
    req.pipe(ask)
  })
  await new Promise<void>((ready) => server.listen(0, ready))
  return { base: `http://localhost:${(server.address() as { port: number }).port}`, stop: () => { server.closeAllConnections(); server.close() } }
}

export async function plantedFaults(base: string, site: string, secrets: Record<string, string>, admin: { email: string; password: string }, env: Record<string, string>, store: Stores) {
  await check('planted-faults', 'The checks notice faults put into a copy of the site on purpose', async ({ fail, note }) => {
    const all = WIDTHS.splice(0, WIDTHS.length, 390), seen = new Set<string>()
    let n = 0
    try {
      for (const [id, list] of faults(site, secrets.PAYLOAD_SECRET, store)) {
        const trouble = new Set<string>(), copy = await copyWith(base, list, trouble)
        try {
          const found = (await aside([id], () => id === 'papers' ? papersCheck(copy.base, admin, store) : id === 'second-step' ? secondStepCheck(copy.base, admin, env) : siteChecks(copy.base, site, { admin: id === 'media-rules' ? admin : undefined, build: id === 'security' ? { dir: '.next', secrets: { ...secrets, PLANTED_TOKEN: IN_THE_BUILD } } : undefined }))).find((r) => r.id === id)
          const said = found?.notes.filter((m) => m.startsWith('FAIL')) ?? []
          for (const f of list) if (f.what) { n++; if (!said.some((m) => f.says.test(m))) fail(`“${id}” does not notice ${f.what}. It says: ${said.slice(0, 3).join(' | ').slice(0, 300) || found?.reason || 'nothing'}`) }
          for (const t of trouble) fail(`A planted fault in “${id}” has gone out of date: ${t}`)
          seen.add(id)
        } finally { copy.stop() }
      }
      // A trial address that is as it should be is not blamed for keeping search engines away, and one that is not is.
      for (const [list, right] of [[[AWAY], true], [onTrial, false]] as const) {
        const trouble = new Set<string>(), copy = await copyWith(base, [...list], trouble)
        try {
          const said = (await aside(['crawlers'], () => siteChecks(copy.base, site, { trial: true }))).find((r) => r.id === 'crawlers')?.notes.filter((m) => m.startsWith('FAIL')) ?? ['nothing at all']
          if (right && said.length) fail(`“crawlers” blames a trial address for what is right there: ${said.slice(0, 3).join(' | ').slice(0, 300)}`)
          for (const f of list) if (f.what) { n++; if (!said.some((m) => f.says.test(m))) fail(`“crawlers” does not notice ${f.what}. It says: ${said.slice(0, 3).join(' | ').slice(0, 300) || 'nothing'}`) }
        } finally { copy.stop() }
      }
    } finally { WIDTHS.splice(0, WIDTHS.length, ...all); for (const place of store.files.keys()) if (place.startsWith('locked/')) store.files.delete(place) }
    note(`${n} faults were put into a copy of the site, and noticed, by ${seen.size} checks: ${[...seen].join(', ')}.`)
    note('Not tried this way: speed, which takes too long, and the other checks that write test entries of their own.')
  })
}
