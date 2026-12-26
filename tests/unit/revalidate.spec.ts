import { afterEach, describe, expect, it, vi } from 'vitest'
import { PRICED, refresh, refreshPrices } from '@/hooks/revalidate'

const { later, renewed } = vi.hoisted(() => ({ later: [] as (() => Promise<unknown>)[], renewed: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: renewed }))
vi.mock('next/server', () => ({ after: (work: () => Promise<unknown>) => { later.push(work) } }))
afterEach(() => { vi.useRealTimers(); renewed.mockClear(); later.length = 0 })

// Whoever asks for a page while a change to it is being stored is given the old one, and Next.js keeps that as the newest.
describe('the pages after a change', () => {
  it.each([['all of them', refresh, ['/', 'layout']], ['those with a price', refreshPrices, [PRICED, 'page']]])('%s are made new at once, and again when those that were on their way have arrived', async (_, make, which) => {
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
