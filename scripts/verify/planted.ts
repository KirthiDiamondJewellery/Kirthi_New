import { randomBytes } from 'node:crypto'
import http from 'node:http'
import { DEFAULT_BANNED } from '../../src/lib/bannedVocabulary'
import { aside, check } from './lib'
import { siteChecks, WIDTHS } from './site'

/**
 * The test of the checks. A copy of the running site is served with faults put into it on purpose, and each check has to
 * notice every one of them and name it. A check that stays quiet here would stay quiet about the real thing too.
 */
type Answer = { status: number; headers: http.IncomingHttpHeaders; body: Buffer }
type Fault = { what: string; at: string | RegExp; says: RegExp; change: (a: Answer, agent: string) => void }

/** A fault that finds nothing to change has gone out of date, and says so instead of pretending. */
const swap = (from: string | RegExp, to: string) => (a: Answer) => {
  const before = a.body.toString('utf8'), after = before.replace(from, to)
  if (after === before) throw new Error(`there is no ${from} to change`)
  a.body = Buffer.from(after)
}
/** At the end of the page, where React leaves strange elements alone. Inside the page it would tidy them away. */
const add = (html: string) => swap('</body>', html.replaceAll('$', '$$$$') + '</body>')
const answer = (status: number) => (a: Answer) => { a.status = status }
const script = (code: string) => add(`<script>${code}</script>`)
const style = (rules: string) => add(`<style>${rules}</style>`)
const data = (json: object) => add(`<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...json })}</script>`)
const ANY = /^\/(shop|journal|contact)?$/
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

const faults = (site: string, secret: string): [string, Fault[]][] => [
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
    { what: 'an icon that is gone', at: '/icon-192.png', says: /\/icon-192\.png is missing/, change: answer(404) },
    { what: 'a house without its founding year', at: ANY, says: /no founding date/, change: swap(/"foundingDate":"[^"]*",?/, '') },
  ]],
  ['crawlers', [
    { what: 'a page that shows an assistant less than a person', at: '/shop', says: /GPTBot gets a different page/, change: (a, agent) => { if (agent.includes('GPTBot')) swap(/<main[\s\S]*<\/main>/, '<main><h1>The Boutique</h1><p>One two three four five six seven eight.</p></main>')(a) } },
    { what: 'a page that tells Bing to stay away', at: '/journal', says: /tells Bingbot not to index it \(header\)/, change: (a, agent) => { if (agent.includes('Bingbot')) a.headers['x-robots-tag'] = 'noindex' } },
    { what: 'an assistant that is refused', at: '/contact', says: /PerplexityBot gets 403 for \/contact/, change: (a, agent) => { if (agent.includes('PerplexityBot')) a.status = 403 } },
    { what: 'a robots.txt that closes the Boutique to one assistant', at: '/robots.txt', says: /turns ClaudeBot away from \/shop/, change: swap(/(User-Agent: ClaudeBot\n)/i, '$1Disallow: /shop\n') },
  ]],
  ['structured-data', [
    { what: 'data for search engines that cannot be read', at: '/shop', says: /\/shop: a JSON-LD block is not valid JSON/, change: swap('<script type="application/ld+json">', '<script type="application/ld+json">{') },
    { what: 'a house with two names', at: '/contact', says: /Organization details differ/, change: data({ '@type': 'Organization', name: 'Another house', url: site }) },
    { what: 'a kind of data nobody decided on', at: '/journal', says: /unexpected type AggregateRating/, change: data({ '@type': 'AggregateRating' }) },
    { what: 'a piece with stars nobody gave', at: '/journal', says: /Product carries a rating/, change: data({ '@type': 'Product', name: 'x', url: site, aggregateRating: { ratingValue: 5 } }) },
    { what: 'a piece offered at no price', at: '/journal', says: /an offer without a real price/, change: data({ '@type': 'Product', name: 'x', url: site, offers: { price: 0 } }) },
  ]],
  ['content-rules', [
    { what: 'an exclamation mark', at: '/shop', says: /\/shop contains “!”/, change: add('<p>Welcome!</p>') },
    { what: 'text that only fills a space', at: '/journal', says: /\/journal contains “Lorem ipsum”/, change: add('<p>Lorem ipsum</p>') },
    { what: 'a word the house does not use', at: '/contact', says: new RegExp(`/contact uses “${DEFAULT_BANNED[0]}”`), change: add(`<p>${DEFAULT_BANNED[0]}</p>`) },
    { what: 'a picture loaded from somewhere else', at: '/', says: /loads or links https:\/\/example\.com\/pixel/, change: add('<img src="https://example.com/pixel.gif">') },
  ]],
  ['security', [
    { what: 'a missing security header', at: '/', says: /missing the referrer-policy header/, change: (a) => { delete a.headers['referrer-policy'] } },
    { what: 'a security policy with a hole', at: '/', says: /lets something in from outside/, change: (a) => { a.headers['content-security-policy'] += '; img-src https://example.com' } },
    { what: 'a server that names its software', at: '/', says: /announces what it runs on/, change: (a) => { a.headers['x-powered-by'] = 'Next.js' } },
    { what: 'a call by the clock that the site does not know', at: '/housekeeping', says: /\/housekeeping, which the host calls by the clock, answers a stranger with 404/, change: answer(404) },
    { what: 'requests of customers that anybody can read', at: '/api/enquiries', says: /\/api\/enquiries answers a stranger with 200/, change: answer(200) },
    { what: 'an owner’s account that anybody can make', at: '/api/users/first-register', says: /write to \/api\/users\/first-register/, change: answer(200) },
    { what: 'a key inside a page', at: '/contact', says: /\/contact contains PAYLOAD_SECRET/, change: add(`<!-- ${secret} -->`) },
    { what: 'an image service that works for strangers', at: /^\/_next\/image\?url=https%3A%2F%2Fexample\.com/, says: /converts a picture from another site/, change: answer(200) },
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
    { what: 'a form that takes an empty request', at: '/', says: /accepted an empty form/, change: script('addEventListener("click",(e)=>{if(e.target.closest("#enquire [type=submit]"))document.getElementById("enquire").dataset.sent=""},true)') },
    { what: 'a page that is blank without JavaScript', at: '/shop', says: /\/shop has almost nothing to read without JavaScript/, change: add('<noscript><style>main{display:none}</style></noscript>') },
    { what: 'words that wait for an effect which reduced motion switches off', at: '/journal', says: /\/journal keeps words hidden with reduced motion/, change: add('<style>@media (prefers-reduced-motion:reduce){main p{opacity:0}}</style>') },
  ]],
  ['e2e-chromium', [
    { what: 'a menu that lets the keyboard escape behind it', at: '/', says: /the focus is behind the open menu/, change: script('addEventListener("keydown",(e)=>{const m=document.getElementById("menu");if(e.key==="Tab"&&m.open){m.close();m.setAttribute("open","");document.querySelector("header a").focus();e.preventDefault()}},true)') },
    { what: 'something before the way past the menu', at: '/', says: /does not reach “Skip to content”/, change: script('addEventListener("keydown",(e)=>{if(e.key==="Tab"&&!document.querySelector("dialog[open]")){document.querySelector("header a").focus();e.preventDefault()}},true)') },
    { what: 'a link the keyboard reaches beneath the bar', at: '/contact', says: /\/contact: .* key stops at “.*”, which lies beneath/, change: style('html{scroll-padding:0!important}.bar.top{height:220px!important}') },
    { what: 'a bar without room for large letters', at: '/', says: /\/: .*with large letters “.*” on the page/, change: style('.wordmark{white-space:nowrap;flex:none!important}') },
    { what: 'a bar that is printed on every sheet', at: '/', says: /\/: printed, header\.bar top stands on every sheet/, change: style('@media print{.bar.top{position:sticky!important}}') },
    { what: 'a panel that does not say how to close it', at: '/shop', says: /\/shop: at 1180 px no word says how to close/, change: style('.sheet-grip span{display:none!important}') },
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
        const a: Answer = { status: r.statusCode ?? 502, headers: { ...r.headers }, body: Buffer.concat(parts) }
        for (const f of list) if (typeof f.at === 'string' ? f.at === req.url : f.at.test(req.url ?? '')) try { f.change(a, String(req.headers['user-agent'] ?? '')) } catch (e) { trouble.add(`${f.what || f.at}: ${(e as Error).message}`) }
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

export async function plantedFaults(base: string, site: string, secrets: Record<string, string>) {
  await check('planted-faults', 'The checks notice faults put into a copy of the site on purpose', async ({ fail, note }) => {
    const all = WIDTHS.splice(0, WIDTHS.length, 390), seen = new Set<string>()
    let n = 0
    try {
      for (const [id, list] of faults(site, secrets.PAYLOAD_SECRET)) {
        const trouble = new Set<string>(), copy = await copyWith(base, list, trouble)
        try {
          const found = (await aside([id], () => siteChecks(copy.base, site, { build: id === 'security' ? { dir: '.next', secrets } : undefined }))).find((r) => r.id === id)
          const said = found?.notes.filter((m) => m.startsWith('FAIL')) ?? []
          for (const f of list) if (f.what) { n++; if (!said.some((m) => f.says.test(m))) fail(`“${id}” does not notice ${f.what}. It says: ${said.slice(0, 3).join(' | ').slice(0, 300) || found?.reason || 'nothing'}`) }
          for (const t of trouble) fail(`A planted fault in “${id}” has gone out of date: ${t}`)
          seen.add(id)
        } finally { copy.stop() }
      }
    } finally { WIDTHS.splice(0, WIDTHS.length, ...all) }
    note(`${n} faults were put into a copy of the site, and noticed, by ${seen.size} checks: ${[...seen].join(', ')}.`)
    note('Not tried this way: speed, which takes too long, and the checks that write test entries of their own.')
  })
}
