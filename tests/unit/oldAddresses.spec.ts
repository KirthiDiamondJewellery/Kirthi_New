import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { KEPT_ADDRESSES, OLD_ADDRESSES } from '@/data/oldAddresses'
import { resolveRedirect } from '@/lib/redirects'

/** The list the site works from, held against the plan it was made from. An address that was forgotten is a page that search engines lose. */
const plan = readFileSync('docs/discovery/url-redirect-map.md', 'utf8')
const part = (n: number) => plan.split(/^## /m).find((p) => p.startsWith(`${n}. `))!
const addresses = (n: number) => part(n).split('\n').filter((l) => l.startsWith('| `/')).flatMap((l) => [...l.split('|')[1].matchAll(/`(\/[^`]*)`/g)].map((m) => m[1])).filter((p) => !p.includes('['))
const rules = OLD_ADDRESSES.map(([from, to]) => ({ from, to }))

it('every page that keeps its address is in the list, with the ten articles', () => {
  const pages = addresses(1), articles = [...part(4).matchAll(/^\d+\. `([^`]+)`/gm)].map((m) => `/journal/${m[1]}`)
  expect([pages.length, articles.length]).toEqual([17, 10])
  expect([...pages, ...articles].filter((p) => !KEPT_ADDRESSES.includes(p))).toEqual([])
})
it('every address that ends leads on, in one step, to a page that is there', () => {
  const old = addresses(3)
  expect(old.length).toBeGreaterThan(20)
  for (const from of old) {
    const to = resolveRedirect(from.replace('*', 'anything'), rules)?.to
    expect(to, from).toBeTruthy()
    expect([...KEPT_ADDRESSES, '/privacy', '/sitemap.xml'].includes(to!), `${from} leads to ${to}`).toBe(true)
    expect(resolveRedirect(to!, rules), `${from} leads to ${to}, which leads on`).toBeNull()
  }
})
