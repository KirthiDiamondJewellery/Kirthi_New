import { describe, expect, it } from 'vitest'
import { followLinks, isAddress, leadsTo, linksIn, tidyLink } from '@/lib/links'

const SITE = 'https://house.invalid'

describe('one form for every link', () => {
  it('keeps what is right and mends what was typed in a hurry', () => {
    const pairs: [string, string][] = [
      ['/faq', '/faq'], ['/', '/'], ['/Faq/', '/faq'], [' faq ', '/faq'], ['/shop?page=2#rings', '/shop?page=2#rings'], ['#prices', '#prices'], ['', ''],
      ['https://house.invalid/Brides', '/brides'], ['www.house.invalid/brides/', '/brides'], ['HTTP://WWW.HOUSE.INVALID', '/'], ['house.invalid/shop?a=B#C', '/shop?a=B#C'],
      ['www.gia.edu/Report?no=1', 'https://www.gia.edu/Report?no=1'], ['HTTPS://WWW.GIA.EDU/Report', 'https://www.gia.edu/Report'], ['http://old.example.com', 'http://old.example.com'],
      ['maps.app.goo.gl/AbC', 'https://maps.app.goo.gl/AbC'], ['sitemap.xml', '/sitemap.xml'], ['/api/media/file/Ring-A.webp', '/api/media/file/Ring-A.webp'],
      ['info@house.invalid', 'mailto:info@house.invalid'], ['MAILTO:Info@house.invalid', 'mailto:Info@house.invalid'], ['mailto:a@b.co?subject=Ring', 'mailto:a@b.co?subject=Ring'],
      ['tel:+91 98765 43210', 'tel:+919876543210'], ['+91 (484) 123-4567', 'tel:+914841234567'],
    ]
    for (const [typed, kept] of pairs) expect([typed, tidyLink(typed, SITE)]).toEqual([typed, kept])
    // Saved once more, nothing changes any further.
    for (const [, kept] of pairs) expect(tidyLink(kept, SITE)).toBe(kept)
  })
  it('leaves what can be no link as it is, and says so', () => {
    for (const bad of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,x', '//elsewhere.invalid/x', 'vbscript:x', '/two words', 'https://', 'https:// gia.edu', 'https://nodot', '#two words']) expect([bad, isAddress(tidyLink(bad, SITE))]).toEqual([bad, false])
    for (const good of ['/', '/faq', '#prices', 'https://www.gia.edu', 'mailto:a@b.co', 'tel:+914841234567']) expect([good, isAddress(good)]).toEqual([good, true])
  })
})

describe('where a link leads now', () => {
  const ways = { live: new Set(['/', '/shop', '/our-heritage', '/b']), rules: [{ from: '/heritage', to: '/our-heritage' }, { from: '/b', to: '/shop' }, { from: '/sleeping', to: '/not-yet' }, { from: '/gone', to: '', gone: true }, { from: '/blog/*', to: 'https://blog.example.com/all' }] }
  it('goes past an old address to the page, and nowhere while there is no page', () => {
    const to = (l: string) => leadsTo(l, ways)
    expect([to('/shop'), to('/heritage#family'), to('/b'), to('/sleeping'), to('/gone'), to('/nowhere'), to('/blog/one?x=1'), to('/sitemap.xml'), to('https://www.gia.edu/'), to('javascript:x'), to(''), leadsTo(null, ways)])
      .toEqual(['/shop', '/our-heritage#family', '/b', null, null, null, 'https://blog.example.com/all', '/sitemap.xml', 'https://www.gia.edu/', null, null, null])
  })
  it('finds the links of an entry with their places, and leaves the words where a link is taken out', () => {
    const at = (url: string) => ({ type: 'link', fields: { linkType: 'custom', url }, children: [{ type: 'text', text: 'here' }] })
    const entry = { when: new Date(0), title: 'x', link: '/not-a-button', layout: [{ blockType: 'hero', actionLabel: 'Go', actionLink: '/heritage' }, { blockType: 'hero', actionLink: '/nowhere' }, { blockType: 'callToAction', action: 'call', link: '/nowhere' }, { blockType: 'richText', body: { root: { children: [at('/nowhere'), at('/shop'), { type: 'link', fields: { linkType: 'internal', url: null, doc: { value: { slug: 'x' } } } }] } } }] }
    expect(linksIn(entry)).toEqual([{ path: 'layout.0.actionLink', link: '/heritage' }, { path: 'layout.3.body.root.children.0', link: '/nowhere' }, { path: 'layout.3.body.root.children.1', link: '/shop' }])
    const out = followLinks(entry, ways) as typeof entry
    expect([out.when, out.link, out.layout[0].actionLink, out.layout[1].actionLink]).toEqual([entry.when, '/not-a-button', '/our-heritage', '/nowhere'])
    expect(JSON.stringify(out.layout[3])).toBe(JSON.stringify(entry.layout[3]).replace('"url":"/nowhere"', '"url":null'))
    expect(entry.layout[0].actionLink).toBe('/heritage')
  })
})
