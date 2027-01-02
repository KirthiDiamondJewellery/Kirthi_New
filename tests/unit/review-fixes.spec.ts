import { describe, expect, it } from 'vitest'
import { AI_AGENTS } from '@/lib/aiAgents'
import { findBanned } from '@/lib/bannedVocabulary'
import { redirectProblem } from '@/lib/redirects'
import { reservedProblem, rootSlug } from '@/lib/slug'
import { absoluteUrl, safeCanonical, oneLine } from '@/lib/text'

describe('search engines are never switched off with the AI settings', () => {
  it('Google, Bing, Apple and DuckDuckGo are marked as engines, not AI agents', () => {
    for (const agent of ['Googlebot', 'Bingbot', 'Applebot', 'DuckDuckBot']) expect(AI_AGENTS.find((a) => a.agent === agent)?.use).toBe('engine')
  })
})

describe('banned words cannot be disguised', () => {
  const list = ['concierge', 'private viewing']
  it.each(['concierges', 'private-viewing', 'con­cierge', 'conci​erge', 'ｃｏｎｃｉｅｒｇｅ', 'conci&#101;rge', 'private <b>viewing</b>', 'PRIVATE VIEWINGS'])('catches %s', (text) => expect(findBanned(text, list).length).toBe(1))
  it('still leaves honest words alone', () => expect(findBanned('a private consultation, viewed in daylight', list)).toEqual([]))
})

describe('page addresses', () => {
  it('refuses addresses that belong to the site itself', () => {
    for (const s of ['shop', 'journal', 'admin', 'api/pieces', 'media', 'shop/a-piece', 'contact', 'preview', 'enquire', 'buy', 'order', 'orders', 'complaints', 'who-you-buy-from']) expect(reservedProblem(s)).toMatch(/already used by the site/)
    for (const s of ['shop', 'journal', 'contact']) { expect(reservedProblem(s, 'policies')).toMatch(/already used by the site/); expect(reservedProblem(s, 'pages')).toBeNull() }
    expect(reservedProblem('shop/a-piece', 'pages')).toMatch(/already used by the site/)
    expect(reservedProblem('heritage')).toBeNull()
    expect(reservedProblem('pages/policies')).toBeNull()
  })
  it('tidies a typed address', () => {
    expect(rootSlug('  /Pages//Exchange Policy/ ')).toBe('pages/exchange-policy')
    expect(rootSlug('Ünïcode Päge')).toBe('unicode-page')
  })
})

describe('redirects', () => {
  it('cannot send the home page away', () => expect(redirectProblem({ from: '/', to: '/shop' }, [])).toMatch(/home page/))
  it('cannot point off the site by a double slash', () => expect(redirectProblem({ from: '/a', to: '//evil.example.com/x' }, [])).toMatch(/full address/))
  it('cannot point at itself through a full address', () => expect(redirectProblem({ from: '/a', to: 'https://kirthidiamonds.com/a' }, [], { site: 'https://kirthidiamonds.com' })).toMatch(/itself/))
})

describe('text helpers', () => {
  it('does not double an address that is already complete', () => {
    expect(absoluteUrl('https://x.test', 'https://x.test/api/media/file/a.webp')).toBe('https://x.test/api/media/file/a.webp')
    expect(absoluteUrl('https://x.test', '/api/media/file/a.webp')).toBe('https://x.test/api/media/file/a.webp')
  })
  it('accepts a canonical only on this site', () => {
    expect(safeCanonical('https://x.test', 'https://evil.example.com/steal')).toBeNull()
    expect(safeCanonical('https://x.test', 'javascript:alert(1)')).toBeNull()
    expect(safeCanonical('https://x.test', '/heritage')).toBe('https://x.test/heritage')
    expect(safeCanonical('https://x.test', 'https://x.test/heritage')).toBe('https://x.test/heritage')
  })
  it('flattens text to one clean line', () => expect(oneLine('a\n# Injected\u0007 heading\n> quote')).toBe('a # Injected heading > quote'))
})
