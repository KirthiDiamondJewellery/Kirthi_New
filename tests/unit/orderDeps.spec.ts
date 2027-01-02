import type { Payload } from 'payload'
import { afterEach, expect, it, vi } from 'vitest'
import { depsNow } from '@/lib/orders/deps'
import { TRIAL } from '../shopOpen'

const { later, renewed } = vi.hoisted(() => ({ later: [] as (() => Promise<unknown>)[], renewed: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: renewed }))
vi.mock('next/server', () => ({ after: (work: () => Promise<unknown>) => { later.push(work) } }))
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); renewed.mockClear(); later.length = 0 })

/** What the site gives to the steps of an order, where the other tests give them a clock and a Razorpay of their own. */
const error = vi.fn(), deps = () => depsNow({ logger: { error } } as unknown as Payload)
const soon = () => new Promise((done) => setTimeout(done, 20))

it('the keys of the host, and none while one of them is missing', () => {
  expect(deps().keys).toBeNull()
  for (const [k, v] of Object.entries(TRIAL)) vi.stubEnv(k, v)
  expect(deps().keys).toMatchObject({ id: TRIAL.RAZORPAY_KEY_ID, webhook: TRIAL.RAZORPAY_WEBHOOK_SECRET, api: 'https://api.razorpay.com' })
  vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', ' ')
  expect(deps().keys).toBeNull()
})
it('the clock and the way to Razorpay as they are at the moment of asking', async () => {
  const fetched = vi.fn(async () => new Response('there'))
  const d = deps(); vi.stubGlobal('fetch', fetched)
  expect(await (await d.fetcher('https://pages.invalid/x', { method: 'GET' })).text()).toBe('there')
  expect(fetched).toHaveBeenCalledWith('https://pages.invalid/x', { method: 'GET' })
  expect(Math.abs(d.now().getTime() - Date.now())).toBeLessThan(1000)
})
it('makes the page of one piece new, or the whole site', async () => {
  deps().refresh({ piece: 'lotus-ring' }); await soon()
  deps().refresh('site'); await soon()
  expect(renewed.mock.calls).toEqual([['/shop/lotus-ring', undefined], ['/', 'layout']])
})
it('does what is put off once the answer is out. If that goes wrong nobody is told but the log, and the log only what kind of fault it was', async () => {
  const done = vi.fn(async () => {}), d = deps()
  d.later(done); d.later(() => Promise.reject(Object.assign(new Error('params: buyer@pages.invalid'), { name: 'Query', cause: { code: '53300' } })))
  expect(done).not.toHaveBeenCalled()
  await Promise.all(later.map((work) => work()))
  expect([done.mock.calls.length, error.mock.calls]).toEqual([1, [[expect.objectContaining({ kind: 'Query', code: '53300' }), expect.any(String)]]])
  expect(JSON.stringify(error.mock.calls)).not.toContain('buyer@')
})
