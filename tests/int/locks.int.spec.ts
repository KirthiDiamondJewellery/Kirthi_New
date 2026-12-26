import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { mediaUsage, paperUsage } from '@/lib/mediaUsage'

let payload: Payload
beforeAll(async () => { payload = await getPayload({ config: await (await import('@/payload.config')).default }) }, 120_000)
afterAll(async () => { await payload.destroy() })

/**
 * Whoever deletes a photograph, or empties its alt text, makes the site look through every list for it, inside the save.
 * Each table that is read stays locked until the save is over, and a usual server has room for 64 × 100 locks. With a table
 * for every kind of section one look took 3,750 of them, so two people at once could stop everybody.
 */
it('looking for the pages that use a photograph or a paper leaves room for many people at once', async () => {
  const data = await sharp({ create: { width: 200, height: 250, channels: 3, background: '#a63' } }).png().toBuffer()
  const photo = await payload.create({ collection: 'media', data: { alt: 'A ring', provenance: 'original', source: 'House', takenOn: '2026-01-01' } as never, file: { data, mimetype: 'image/png', name: 'locks.png', size: data.length } })
  const db = payload.db as unknown as { beginTransaction: () => Promise<string>; rollbackTransaction: (id: string) => Promise<void>; sessions: Record<string, { db: { execute: (q: string) => Promise<{ rows: { n: number }[] }> } }> }
  for (const [what, look] of [['a photograph', mediaUsage], ['a paper', paperUsage]] as const) {
    const id = await db.beginTransaction()
    try {
      await look(payload, photo.id, { payload, transactionID: id, context: {} } as never)
      const { rows } = await db.sessions[id].db.execute('SELECT count(*)::int AS n FROM pg_locks WHERE pid = pg_backend_pid()')
      expect(rows[0].n, what).toBeGreaterThan(20)
      expect(rows[0].n, what).toBeLessThan(1000)
    } finally { await db.rollbackTransaction(id) }
  }
  await payload.delete({ collection: 'media', id: photo.id })
}, 60_000)
