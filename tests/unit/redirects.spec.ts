import { describe, expect, it } from 'vitest'
import { normalisePath, resolveRedirect, redirectProblem } from '@/lib/redirects'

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

describe('redirectProblem', () => {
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
