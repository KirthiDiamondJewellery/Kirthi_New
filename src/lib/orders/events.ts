import type { AlarmCode, Deps, Ids } from './contract'

/** Alarms (12.4) and the queue of mails (14.1). Not built yet (builder B): no alarm is written, and nothing is sent. */
export const raise = async (_deps: Deps, _code: AlarmCode, _x: { order?: number; fact: string; ids?: Ids; mail?: boolean }): Promise<void> => {}
export async function sendDue(deps: Deps, _limit?: number): Promise<{ sent: number; waiting: number }> {
  const waiting = await deps.payload.count({ collection: 'order-events', where: { and: [{ kind: { equals: 'mail' } }, { doneAt: { exists: false } }] }, overrideAccess: true })
  return { sent: 0, waiting: waiting.totalDocs }
}
