import { MinimalTemplate } from '@payloadcms/next/templates'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { AdminViewServerProps, Payload } from 'payload'
import { getSafeRedirect } from 'payload/shared'
import { dayInWords } from '@/lib/india'
import { qr, qrPath } from '@/lib/qr'
import { appName, asksFor, doorFor, heldFor, NEW_KEY } from '@/lib/secondStep'
import type { User } from '@/payload-types'
import { Logo } from './Logo'
import { CodeForm, OwnStep, SetUpForm, TakeOff } from './SecondStepForms'

type Asked = { [key: string]: string | string[] | undefined }
const wayOn = (asked?: Asked) => getSafeRedirect({ fallbackTo: '/admin', redirectTo: asked?.redirect ?? '' })
const HELP = 'An owner can take the second step off your account, under Settings, Users. If there is no other owner, whoever looks after the site does it. Your password stays.'

/** After the password: the page for the code, or for setting it up. It opens only for a browser in which the password was right a moment ago. */
export async function SecondStep({ initPageResult: { req }, searchParams }: AdminViewServerProps) {
  const to = wayOn(searchParams)
  if (req.user) redirect(to)
  const door = await doorFor(req.payload, req.headers)
  if (!door) redirect(`/admin/login?redirect=${encodeURIComponent(to)}`)
  const drawn = door.is === 'set-up' ? qr(door.link) : null
  return (
    <MinimalTemplate className="login">
      <main>
        <div className="login__brand"><Logo /></div>
        <div className="kd-door">
          {door.is === 'set-up' ? <SetUpForm app={appName()} letters={door.letters} link={door.link} picture={{ size: drawn!.length, path: qrPath(drawn!) }} to={to} /> : <CodeForm app={appName()} to={to} help={HELP} newKey={door.is === 'lost' ? NEW_KEY : undefined} />}
        </div>
      </main>
    </MinimalTemplate>
  )
}

/** On the sign-in page: whoever has given the password already goes on to the code. */
export async function LeadOn({ payload, searchParams }: { payload: Payload; searchParams?: Asked }) {
  if (await doorFor(payload, await headers())) redirect(`/admin/second-step?redirect=${encodeURIComponent(wayOn(searchParams))}`)
  return null
}

/** On the page of an account: whether its second step is set up, and what can be done about it. Nothing, as long as this person is not asked for one. */
export async function SecondStepOf({ payload, data, user }: { payload: Payload; data?: Partial<User>; user?: { id: number; role?: string } | null }) {
  if (!data?.id || !(await asksFor(payload, data))) return null
  const held = await heldFor(payload, data.id), own = user?.id === data.id
  return (
    <div className="kd-card kd-consent">
      <h3>Second step at sign-in</h3>
      {!held ? <p>Not set up yet. {own ? 'You are led there at your next sign-in.' : 'It is set up at the next sign-in. Until then the password alone is enough to get there, so it is best done soon.'}</p>
        : <p>Set up on {dayInWords(held.createdAt)}. {['No spare code is', 'One spare code is'][held.spares.length] ?? `${held.spares.length} spare codes are`} left.</p>}
      {held && own ? <OwnStep app={appName()} id={data.id} /> : null}
      {held && !own && user?.role === 'owner' ? <TakeOff id={data.id} /> : null}
    </div>
  )
}
export default SecondStep
