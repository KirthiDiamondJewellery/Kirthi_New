import { APIError, type Payload } from 'payload'
import type { Verification } from '@/payload-types'
import { sendMail } from './mailFoot'

/** What the check of the live site sends when it is done (scripts/verify/tell.mjs). It comes from outside, so nothing in it is taken as it is. */
type Sent = { target?: unknown; passed?: unknown; failed?: unknown; waiting?: unknown; finished?: unknown; faults?: unknown; reportUrl?: unknown } | null
type Fault = { id: string; title: string; found: string }

const DAY = 86_400_000
const line = (v: unknown, most: number) => (typeof v === 'string' ? v : '').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().slice(0, most)
const count = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1000 ? (v as number) : 0)
/** The report lies at GitHub, beneath the run that wrote it. An address of any other kind is no link for staff to press. */
const atGitHub = (v: unknown) => (typeof v === 'string' && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+$/.test(v) ? v : null)
const checks = (n: number) => `${n} check${n === 1 ? '' : 's'}`

/** Whether the check has stopped reporting: it runs every night, so after two and a half days without a word something is wrong with it. */
export const checkIsLate = (last: Pick<Verification, 'checkedAt'>, now = new Date()) => Boolean(last.checkedAt) && now.getTime() - Date.parse(last.checkedAt!) > 2.5 * DAY

/** What the last check says in one line, for the first page of the admin. */
export const checkInWords = (v: Verification) => `${v.failed ? `${checks(v.failed)} failed` : v.unfinished ? 'it stopped before the end' : 'nothing failed'}, ${v.passed ?? 0} passed${v.waiting ? `, ${v.waiting} waiting` : ''}`

/**
 * Keeps what the check has found, and writes to the house when there is something to know: when something new fails, again
 * after a week in which it was not repaired, and when everything is right again. Whoever wants to hear every night says so.
 */
export async function noteCheck(payload: Payload, sent: Sent, now = new Date()): Promise<{ kept: true; told: boolean }> {
  if (!sent || typeof sent !== 'object' || typeof sent.finished !== 'boolean') throw new APIError('This is not the result of a check.', 400, undefined, true)
  const faults: Fault[] = (Array.isArray(sent.faults) ? sent.faults : []).slice(0, 25).flatMap((f) => (f && typeof f === 'object' ? [{ id: line(f.id, 40), title: line(f.title, 140), found: line(f.found, 400) }] : [])).filter((f) => f.title)
  const failed = Math.max(count(sent.failed), faults.length), unfinished = !sent.finished
  const before = await payload.findGlobal({ slug: 'verification', depth: 0 })
  const target = line(sent.target, 200), reportUrl = atGitHub(sent.reportUrl)
  const found = faults.map((f) => `${f.title}\n${f.found || 'It does not say what.'}`).join('\n\n') || null

  // What somebody has been told last: which checks had failed, and when that was.
  const [known = '', at = ''] = (before.told ?? '').split(' | ')
  const wrong = failed > 0 || unfinished ? [unfinished ? 'unfinished' : '', ...faults.map((f) => f.id)].filter(Boolean).sort().join(' ') || 'something' : ''
  const news = wrong ? wrong !== known || now.getTime() - Date.parse(at) > 7 * DAY : Boolean(known)
  const site = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
  const to = (news || before.everyNight) && process.env.SMTP_HOST ? before.mailTo || site.email : null
  let told = false
  if (to) {
    const opening = unfinished ? `The check of ${target || 'the site'} stopped before the end, so nobody knows whether everything is right.${faults.length ? ' Until then it had found this:' : ''}`
      : wrong ? `The check of ${target || 'the site'} opened every page and found this:`
        : `The check of ${target || 'the site'} opened every page and found nothing wrong.${known ? ' What it found before is repaired.' : ''}`
    const admin = `${(process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')}/admin`
    try {
      await sendMail(payload, {
        to, subject: `Check of the website: ${unfinished ? 'it stopped before the end' : wrong ? `${checks(failed)} failed` : known ? 'everything is right again' : 'nothing failed'}`,
        text: [opening, ...faults.map((f, i) => `${i + 1}. ${f.title}\n${f.found}`), failed && !found ? 'It did not say which check failed.' : '', wrong ? 'Please pass this on to whoever looks after the site.' : '', reportUrl ? `The whole report, for whoever looks after the site: ${reportUrl}` : '', `The last result stands on the first page of the admin: ${admin}`].filter(Boolean).join('\n\n'),
      })
      told = true
    } catch (e) {
      // Not marked as told, so the next night tries again.
      payload.logger.error({ err: e }, 'The result of the check could not be mailed.')
    }
  }
  await payload.updateGlobal({ slug: 'verification', context: { internal: true }, data: {
    checkedAt: now.toISOString(), target: target || null, passed: count(sent.passed), failed, waiting: count(sent.waiting), unfinished, found, reportUrl,
    // Without a mail server nobody has been told, and nothing is marked as told.
    ...(told ? { told: wrong ? `${wrong} | ${now.toISOString()}` : null } : {}),
  } })
  return { kept: true, told }
}
