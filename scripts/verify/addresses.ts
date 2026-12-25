import { KEPT_ADDRESSES, OLD_ADDRESSES } from '../../src/data/oldAddresses'
import { check, runBeside, tail } from './lib'

type Admin = { email: string; password: string }
const body = { root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'text', text: 'Written by the check.', format: 0, detail: 0, mode: 'normal', style: '', version: 1 }] }] } }
const hop = async (url: string) => { const r = await fetch(url, { redirect: 'manual' }); return { status: r.status, to: r.headers.get('location') ?? '', html: await r.text() } }

/**
 * Old addresses. On a throwaway database the rules are loaded and every page they lead to is made for the check; on a real
 * site its own pages answer. Either way each old address must reach a page that opens, in one step.
 */
export async function addressChecks(base: string, admin: Admin | undefined, env: Record<string, string>) {
  await check('legacy-urls', 'Every address of the old site opens or leads to its page in one step', async ({ fail, note }) => {
    const made: [string, number][] = []
    let auth: Record<string, string> = {}
    const post = async (path: string, data: object) => { const r = await fetch(base + path, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(data) }); return { ok: r.ok, json: (await r.json()) as { token?: string; doc?: { id: number }; errors?: unknown } } }
    const make = async (collection: string, data: object) => { const r = await post(`/api/${collection}`, data); if (!r.json.doc) throw new Error(`Could not create a test entry in ${collection}: ${JSON.stringify(r.json).slice(0, 300)}`); made.push([collection, r.json.doc.id]); return r.json.doc.id }
    const waitFor = async (ok: () => Promise<boolean>) => { for (let i = 0; i < 40; i++) { if (await ok()) return true; await new Promise((r) => setTimeout(r, 1000)) } return false }
    if (admin) {
      auth = { authorization: `JWT ${(await post('/api/users/login', admin)).json.token}` }
      const loaded = await runBeside('pnpm', ['-s', 'load:addresses'], env)
      if (!/^\d+ old addresses added/m.test(loaded.out)) throw new Error('The old addresses could not be loaded: ' + tail(loaded.out))
      // While nothing is published the rules rest: an old address says that there is no page, and does not lead to an empty one.
      if ((await hop(base + '/about')).status !== 404) fail('/about leads to /maison although that page is not published')
      const author = await make('authors', { name: 'Addresses Author', credentials: 'Test entry', biography: 'Writes for the check.' })
      const missing = [...new Set([...KEPT_ADDRESSES, ...OLD_ADDRESSES.map(([, to]) => to)])].filter((p) => !/\.xml$/.test(p))
      for (const p of missing) {
        if ((await fetch(base + p, { redirect: 'manual' })).status === 200) continue
        if (p.startsWith('/journal/')) await make('journal', { title: `Old address ${p.slice(9, 60)}`, slug: p.slice(9), summary: 'Written by the check.', directAnswer: 'Written by the check.', author, publishedOn: '2020-01-01T00:00:00.000Z', _status: 'published' })
        else if (/policies|exchange-policy|terms/.test(p)) await make('policies', { title: `Old address ${p}`, slug: p.slice(1), summary: 'Written by the check.', body, _status: 'published' })
        else await make('pages', { title: `Old address ${p}`, slug: p.slice(1), _status: 'published' })
      }
      await waitFor(async () => (await hop(base + '/about')).status === 301)

      // What staff may type under Redirects, and what they may not.
      if ((await post('/api/redirects', { from: '/shop?product=x', to: '/journal' })).ok) fail('A redirect typed as /shop?product=x is accepted, which would send the whole Boutique away')
      if ((await post('/api/redirects', { from: '/shop', to: '/journal' })).ok) fail('A redirect away from the Boutique is accepted')
      await make('redirects', { from: '/verification-removed', gone: true })
      await waitFor(async () => (await hop(base + '/verification-removed')).status === 410)
      const removed = await hop(base + '/verification-removed')
      if (removed.status !== 410 || !/<h1[^>]*>[^<]+<\/h1>/.test(removed.html) || !removed.html.includes('href="/shop"')) fail(`A page removed for good should say so with a way on, and answer 410. It answers ${removed.status}`)
    }

    let steps = 0
    for (const p of KEPT_ADDRESSES) { const r = await hop(base + p); if (r.status !== 200) fail(`${p} is a page of the old site and answers ${r.status}`) }
    // A family is asked with an address below it, and with the address itself.
    const asked = OLD_ADDRESSES.flatMap(([from, to]) => (from.endsWith('/*') ? [[from.slice(0, -2), to], [from.replace('*', 'something/old'), to]] : [[from, to]]))
    asked.push(['/shop?product=aurora-borealis', '/shop'], ['/brides?gallery=anjali-k', '/brides'], ['/About/', '/maison'], ['/POST/Some-Article/', '/journal'])
    for (const [from, to] of asked) {
      const r = await hop(base + from)
      if (r.status !== 301 || new URL(r.to, base).pathname !== to) { fail(`${from} should lead to ${to} in one step. It answers ${r.status} ${r.to}`); continue }
      const page = await hop(new URL(new URL(r.to, base).pathname, base).href)
      if (page.status !== 200) fail(`${from} leads to ${to}, which answers ${page.status}`)
      steps++
    }
    const category = await hop(base + '/journal?category=bridal')
    if (category.status !== 200 || !/<link rel="canonical" href="[^"?]*\/journal"/.test(category.html)) fail('/journal?category=… should show the Journal and name /journal as its address')
    note(`${KEPT_ADDRESSES.length} addresses that stay were opened, and ${steps} old ones reached their page in one step.`)
    for (const [collection, id] of made.reverse()) await fetch(`${base}/api/${collection}/${id}`, { method: 'DELETE', headers: auth })
  })
}
