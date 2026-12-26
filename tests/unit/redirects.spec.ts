import { describe, expect, it } from 'vitest'
import { cleanQuery, normalisePath, resolveRedirect, redirectProblem } from '@/lib/redirects'
import { ownPath } from '@/lib/site'

const rules = [
  { from: '/old', to: '/new', permanent: true },
  { from: '/gone', to: '', permanent: true, gone: true },
  { from: '/temp', to: '/shop', permanent: false },
]

describe('normalisePath', () => {
  it('lowercases, strips trailing slash, query and hash', () => {
    expect(normalisePath('/Old/?a=1#x')).toBe('/old')
  })
  it('keeps the root', () => {
    expect(normalisePath('/')).toBe('/')
  })
  it('adds a leading slash', () => {
    expect(normalisePath('old')).toBe('/old')
    expect(['//old', '/old//', '//old///page/'].map(normalisePath)).toEqual(['/old', '/old', '/old/page'])
  })
  it('reads the signs that a browser writes for letters, once, and leaves what is no sign', () => {
    expect(['/CAF%C3%89/', '/cafe\u0301', '/caf%c3%a9', '/our%20story'].map(normalisePath)).toEqual(['/café', '/café', '/café', '/our story'])
    // A slash or a question mark that was written with a sign is part of a name, and never becomes a new part of the address.
    expect(['/a%2Fb', '/a%3Fb', '/a%23b', '/a%2525', '/100%', '/%E0%A4%A'].map(normalisePath)).toEqual(['/a%2fb', '/a%3fb', '/a%23b', '/a%25', '/100%', '/%e0%a4%a'])
  })
})

describe('an address of this site', () => {
  it('is known in every spelling, and nothing else is taken for one', () => {
    const of = (a: string) => ownPath(a, 'https://house.test')
    for (const a of ['https://house.test/shop', 'http://house.test/shop', 'HTTPS://WWW.House.Test/shop', 'https://house.test:443/shop', 'http://house.test:80/shop', 'house.test/shop', ' www.house.test/shop ']) expect(of(a), a).toBe('/shop')
    expect([of('https://house.test'), of('https://house.test/a?b=1#c')]).toEqual(['/', '/a?b=1#c'])
    for (const a of ['https://house.test.evil.test/shop', 'https://nothouse.test/', 'https://house.test:8080/', 'https://user@evil.test/house.test', '/shop', '//house.test/shop', 'shop', '', 'mailto:a@house.test']) expect(of(a), a).toBeNull()
    expect(ownPath('https://anything.test/', '')).toBeNull()
  })
})

describe('resolveRedirect', () => {
  it('returns a permanent redirect', () => {
    expect(resolveRedirect('/old/', rules)).toEqual({ to: '/new', status: 301 })
  })
  it('returns a temporary redirect', () => {
    expect(resolveRedirect('/temp', rules)).toEqual({ to: '/shop', status: 302 })
  })
  it('returns 410 for a removed page', () => {
    expect(resolveRedirect('/gone', rules)).toEqual({ to: null, status: 410 })
  })
  it('returns null when nothing matches', () => {
    expect(resolveRedirect('/shop', rules)).toBeNull()
  })
})

describe('a family of old addresses', () => {
  const family = [{ from: '/post/*', to: '/journal' }, { from: '/post/rings/*', to: '/shop' }, { from: '/post/one', to: '/journal/one' }]
  it('covers everything below it, and itself', () => {
    expect(resolveRedirect('/post/anything/at-all', family)).toEqual({ to: '/journal', status: 301 })
    expect(resolveRedirect('/post', family)).toEqual({ to: '/journal', status: 301 })
    expect(resolveRedirect('/posters', family)).toBeNull()
  })
  it('gives way to a closer family, and to a rule for that very address', () => {
    expect(resolveRedirect('/post/rings/gold', family)?.to).toBe('/shop')
    expect(resolveRedirect('/post/one', family)?.to).toBe('/journal/one')
  })
  it('never takes the place of a page that exists', () => {
    expect(resolveRedirect('/post/real', family, new Set(['/post/real', '/journal']))).toBeNull()
  })
})

describe('a rule whose page is not there', () => {
  it('sleeps until the page is published, so that an old address never leads to an empty one', () => {
    const about = [{ from: '/about', to: '/maison' }]
    expect(resolveRedirect('/about', about, new Set(['/']))).toBeNull()
    expect(resolveRedirect('/about', about, new Set(['/', '/maison']))).toEqual({ to: '/maison', status: 301 })
    expect(resolveRedirect('/x', [{ from: '/x', to: 'https://example.com/y' }], new Set(['/']))?.to).toBe('https://example.com/y')
  })
})

describe('cleanQuery', () => {
  it('drops what the old site used for pages of its own, and keeps everything else', () => {
    expect(cleanQuery('/shop', '?product=aurora')).toBe('')
    expect(cleanQuery('/shop', '?product=aurora&utm_source=letter')).toBe('?utm_source=letter')
    expect(cleanQuery('/brides', '?gallery=someone')).toBe('')
    expect(cleanQuery('/journal', '?category=bridal')).toBe('?category=bridal')
    expect(cleanQuery('/contact', '?sent=1')).toBe('?sent=1')
  })
})

describe('redirectProblem', () => {
  it('rejects an address with a question mark: it would send the whole page away', () => {
    expect(redirectProblem({ from: '/shop?product=x', to: '/journal' }, [])).toMatch(/question mark/)
    expect(redirectProblem({ from: '/old', to: '/shop?product=x' }, [])).toMatch(/question mark/)
    expect(redirectProblem({ from: '/old#part', to: '/shop' }, [])).toMatch(/question mark/)
  })
  it('rejects a rule that leads away from a page that exists, or to one that does not', () => {
    const live = new Set(['/', '/shop', '/heritage'])
    expect(redirectProblem({ from: '/heritage/', to: '/shop' }, [], { live })).toMatch(/There is a page at \/heritage/)
    expect(redirectProblem({ from: '/old', to: '/nowhere' }, [], { live })).toMatch(/no published page at \/nowhere/)
    expect(redirectProblem({ from: '/old', to: '/heritage' }, [], { live })).toBeNull()
    expect(redirectProblem({ from: '/old', to: '', gone: true }, [], { live })).toBeNull()
  })
  it('accepts a star only at the end, after a slash', () => {
    expect(redirectProblem({ from: '/post/*', to: '/shop' }, [])).toBeNull()
    for (const from of ['/post*', '/*/x', '/*']) expect(redirectProblem({ from, to: '/shop' }, [])).toMatch(/star|home page/)
    expect(redirectProblem({ from: '/x', to: '/post/*' }, [])).toMatch(/star/)
  })
  it('rejects a redirect to itself', () => {
    expect(redirectProblem({ from: '/a', to: '/a/' }, [])).toMatch(/itself/)
  })
  it('rejects a chain: the target is itself redirected', () => {
    expect(redirectProblem({ from: '/a', to: '/old' }, rules)).toMatch(/chain/)
  })
  it('rejects a chain: an existing redirect points at the new source', () => {
    expect(redirectProblem({ from: '/new', to: '/b' }, rules)).toMatch(/chain/)
  })
  it('rejects a duplicate source', () => {
    expect(redirectProblem({ from: '/old', to: '/c' }, rules)).toMatch(/already/)
  })
  it('accepts external targets and clean rules', () => {
    expect(redirectProblem({ from: '/x', to: 'https://example.com/y' }, rules)).toBeNull()
    expect(redirectProblem({ from: '/x', to: '/shop' }, rules)).toBeNull()
  })
})
