import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { doorFor } from '@/lib/secondStep'
import config from '@/payload.config'
import { asBrowser } from '../asBrowser'
import { codeNow, keyOf } from '../phone'

/** The host may give the site a single connection to the database. Whoever asks for a second one in the middle of a step waits for themselves. */
vi.hoisted(() => { process.env.DATABASE_POOL_MAX = '1' })

let payload: Payload
const OWNER = 'owner@test.invalid', PASSWORD = 'a long enough pass phrase'
beforeAll(async () => { payload = await getPayload({ config: await config }) }, 120_000)
afterAll(async () => { vi.useRealTimers(); await payload.db.destroy?.() })

it('one connection is enough for the first account, for both steps of a sign-in, for a lost phone and for a request that is opened', async () => {
  const b = asBrowser(config), signIn = () => b.signIn(OWNER, PASSWORD), enter = (code: string, more = '') => b.ask(`/api/users/second-step${more}`, { code })
  await payload.updateGlobal({ slug: 'site-settings', data: { secondStep: 'everybody' } })
  expect((await b.ask('/api/users/first-register', { email: OWNER, password: PASSWORD })).status).toBe(202)
  const door = await doorFor(payload, b.headers())
  if (door?.is !== 'set-up') throw new Error('Not led to the set-up')
  const key = keyOf(door.letters), set = await enter(codeNow(key), '/set-up'), { spares } = (await set.json()) as { spares: string[] }
  expect(set.status).toBe(200)
  await b.ask('/api/users/logout')
  expect((await signIn()).status).toBe(202)
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 30_000 })
  expect((await enter(codeNow(key))).status).toBe(200)
  const { user } = await b.get<{ user: { id: number } }>('/api/users/me'), { id } = await payload.create({ collection: 'enquiries', data: { name: 'Somebody made up', phone: '+919000000001' } })
  expect((await b.get<{ id: number }>(`/api/enquiries/${id}`)).id).toBe(id)
  await vi.waitFor(async () => expect((await payload.count({ collection: 'audit-log', where: { action: { equals: 'opened' } } })).totalDocs).toBe(1), 5000)
  expect((await b.ask(`/api/users/${user.id}/second-step/take-off`, { code: spares[0] })).status).toBe(200)
  expect((await payload.count({ collection: 'audit-log', where: { action: { equals: 'second step taken off' } } })).totalDocs).toBe(1)
})
