import { afterEach, describe, expect, it, vi } from 'vitest'
import { PRICED, refresh, refreshPrices } from '@/hooks/revalidate'
import { forgetCopies } from '@/lib/pictures'

const { later, renewed } = vi.hoisted(() => ({ later: [] as (() => Promise<unknown>)[], renewed: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: renewed }))
vi.mock('next/server', () => ({ after: (work: () => Promise<unknown>) => { later.push(work) } }))
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); renewed.mockClear(); later.length = 0 })

// Whoever asks for a page while a change to it is being stored is given the old one, and Next.js keeps that as the newest.
describe('the pages after a change', () => {
  it.each([['all of them', refresh, ['/', 'layout']], ['those with a price', refreshPrices, [PRICED, 'page']], ['one of them, by its address alone', () => refresh('/shop/lotus-ring'), ['/shop/lotus-ring', undefined]]])('%s are made new at once, and again when those that were on their way have arrived', async (_, make, which) => {
    vi.useFakeTimers()
    await make()
    expect(renewed.mock.calls).toEqual([which])
    const rest = Promise.all(later.map((work) => work()))
    await vi.advanceTimersByTimeAsync(2000)
    expect(renewed).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(4000); await rest
    expect(renewed.mock.calls).toEqual([which, which])
  })
})

// The host makes the smaller sizes of a photograph on request and keeps them for up to a month.
describe('the copies of a photograph that is taken off the site', () => {
  it('are taken away at once, and again when one that was just being made has arrived', async () => {
    vi.useFakeTimers()
    const asked: string[][] = []
    vi.stubGlobal(Symbol.for('@vercel/request-context') as never, { get: () => ({ purge: { dangerouslyDeleteBySrcImage: async (s: string[]) => { asked.push(s) } } }) })
    await forgetCopies({ logger: { error: vi.fn() } } as never, [{ url: '/api/media/file/bride.jpg', filename: 'bride.jpg' }] as never)
    const rest = Promise.all(later.map((work) => work()))
    await vi.advanceTimersByTimeAsync(2000)
    expect(asked).toEqual([['/api/media/file/bride.jpg']])
    await vi.advanceTimersByTimeAsync(4000); await rest
    expect(asked).toHaveLength(2)
  })
})
