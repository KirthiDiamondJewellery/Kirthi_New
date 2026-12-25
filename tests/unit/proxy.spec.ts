import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const draft = { isEnabled: false }
vi.mock('next/headers', () => ({ draftMode: async () => draft }))
const visit = async (path: string, cookie = '') => {
  const { proxy } = await import('@/proxy')
  return proxy(new NextRequest(`http://house.test${path}`, { headers: { cookie } }))
}
beforeEach(() => {
  vi.resetModules()
  draft.isEnabled = false
  vi.stubGlobal('fetch', async () => Response.json({ paths: ['/', '/shop'], redirects: [] }))
})

describe('an address that does not exist', () => {
  it('is answered at the door, also when a visitor brings a preview cookie of their own making', async () => {
    expect((await visit('/never')).headers.get('x-middleware-rewrite')).toBe('http://house.test/page-not-found')
    expect((await visit('/never', '__prerender_bypass=made-up')).headers.get('x-middleware-rewrite')).toBe('http://house.test/page-not-found')
    expect((await visit('/shop')).headers.get('x-middleware-next')).toBe('1')
  })
  it('is let through to somebody who really previews: the page may not be published yet', async () => {
    draft.isEnabled = true
    expect((await visit('/never', '__prerender_bypass=real')).headers.get('x-middleware-next')).toBe('1')
  })
})
