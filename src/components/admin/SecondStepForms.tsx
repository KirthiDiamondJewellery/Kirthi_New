'use client'

import { type FormEvent, type ReactNode, type Ref, useRef, useState } from 'react'

type Said = { spares?: string[]; left?: number; errors?: { message?: string }[] }
/**
 * Sends a code, and says why it was refused. While it is on its way nothing can be sent twice. What is sent is what stands in
 * the box: some programs that fill in codes write it there without telling the page.
 */
function useCode(to: string) {
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), box = useRef<HTMLInputElement>(null)
  const send = async (e?: FormEvent): Promise<Said | null> => {
    e?.preventDefault()
    setBusy(true)
    setProblem('')
    try {
      const r = await fetch(to, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: box.current?.value ?? '' }) })
      const said = (await r.json()) as Said
      if (r.ok) return said
      setProblem(said.errors?.[0]?.message ?? 'This did not work. Try again in a moment.')
    } catch {
      setProblem('There is no connection. Try again in a moment.')
    }
    setBusy(false)
    box.current?.select()
    return null
  }
  return { box, busy, problem, send }
}
const CodeBox = ({ code: { box, problem }, label, why = '' }: { code: ReturnType<typeof useCode>; label: string; why?: string }) => (
  <>
    <label className="kd-code">{label}<input id="kd-code" ref={box} inputMode="numeric" autoComplete="one-time-code" maxLength={20} aria-invalid={Boolean(problem)} aria-describedby={`${why} kd-problem`.trim()} /></label>
    <p id="kd-problem" role="alert">{problem}</p>
  </>
)
const Main = ({ busy, children, ...rest }: { busy?: boolean; children: ReactNode; type?: 'submit' | 'button'; onClick?: () => void }) => <button type="submit" {...rest} className="btn btn--style-primary" disabled={busy}>{busy ? 'One moment' : children}</button>
const Other = ({ children, ...rest }: { children: ReactNode; onClick: () => void; disabled?: boolean; ref?: Ref<HTMLButtonElement> }) => <button type="button" {...rest} className="btn btn--style-secondary">{children}</button>
/** Whoever listens to the page instead of looking at it, or uses the keys, goes on at what has come in place of the form or of a button. */
const focus = (it: HTMLElement | null) => it?.focus()
const focusCode = (it: HTMLElement | null) => it?.querySelector('input')?.focus()
/** A whole page is loaded, not only what has changed, because the admin learns only then who is there. */
const go = (to: string) => window.location.assign(to)
const Leave = () => <Other onClick={async () => { await fetch('/api/users/second-step/leave', { method: 'POST', credentials: 'include' }).catch(() => null); go('/admin/login') }}>Back to the sign-in page</Other>

/** Shown once, right after they were made. Only this is printed, whatever stands around it. */
function Spares({ app, spares, children }: { app: string; spares: string[]; children?: ReactNode }) {
  const [says, setSays] = useState('')
  // A browser that does not copy at all has nothing to ask, and that is said like a refusal.
  const copy = async () => { try { await navigator.clipboard.writeText(spares.join('\n')); setSays('Copied.') } catch { setSays('This browser does not copy. Print them, or write them down.') } }
  return (
    <div className="kd-spares">
      <h2 tabIndex={-1} ref={children ? undefined : focus}>Your ten spare codes</h2>
      <p>For the {app}. Each of them lets you in once, in place of the code from the phone.</p>
      <p className="kd-now">They are shown only now. Print them or write them down, and keep them where you keep papers, not in the phone.</p>
      <ol>{spares.map((s) => <li key={s}>{s}</li>)}</ol>
      <div className="kd-answer"><Other onClick={() => window.print()}>Print</Other><Other onClick={copy}>Copy</Other>{children}</div>
      <p role="status">{says}</p>
    </div>
  )
}

export function CodeForm({ app, to, help, newKey }: { app: string; to: string; help: string; newKey?: string }) {
  const code = useCode('/api/users/second-step')
  const [left, setLeft] = useState<number | null>(null)
  if (left !== null) return (
    <>
      <h1 tabIndex={-1} ref={focus}>You are signed in</h1>
      <p>{left ? `That spare code is used up. ${left === 1 ? 'One is' : `${left} are`} left. On the page of your account you can have ten new ones made, or take the second step off to set it up on a new phone. Both ask for one more code.`
        : `That was the last spare code. With your phone at hand you can have ten new ones made on the page of your account. If the phone is lost, ask for help before you sign out. ${help}`}</p>
      <div className="kd-answer"><Main type="button" onClick={() => go(to)}>To the admin</Main></div>
    </>
  )
  return (
    <form onSubmit={async (e) => { const said = await code.send(e); if (said) { if (typeof said.left === 'number') setLeft(said.left); else go(to) } }}>
      <h1>Now the code</h1>
      {newKey ? <p role="alert">{newKey}</p> : <>
        <p>Open the app on your phone and type the six figures it shows for “{app}”. Without the phone, type one of your spare codes.</p>
        <CodeBox code={code} label="Code" /></>}
      <div className="kd-answer">{newKey ? null : <Main busy={code.busy}>Sign in</Main>}<Leave /></div>
      {newKey ? null : <p>Is the phone lost, and there is no spare code? {help}</p>}
    </form>
  )
}

export function SetUpForm({ app, letters, link, picture, to }: { app: string; letters: string; link: string; picture: { size: number; path: string }; to: string }) {
  const code = useCode('/api/users/second-step/set-up')
  const [spares, setSpares] = useState<string[] | null>(null)
  if (spares) return (
    <>
      <h1 tabIndex={-1} ref={focus}>The second step is set up</h1>
      <p>You are signed in. From now on the site asks for a code after your password.</p>
      <Spares app={app} spares={spares}><Main type="button" onClick={() => go(to)}>I have them. To the admin</Main></Spares>
    </>
  )
  return (
    <form onSubmit={async (e) => { const said = await code.send(e); if (said?.spares) setSpares(said.spares) }}>
      <h1>A second step for your account</h1>
      <p>After the password this site asks for a code from your phone. So a password that somebody has found out opens nothing. You set it up once. This page stays open for a quarter of an hour.</p>
      <ol className="kd-steps">
        <li>
          <h2>Take an app that shows codes</h2>
          <p>Google Authenticator and Microsoft Authenticator cost nothing. On a newer iPhone the app “Passwords” does it too.</p>
        </li>
        <li>
          <h2>Add this account to it</h2>
          <p>If the app is on the phone you hold now, open it from here.</p>
          <div className="kd-answer"><a className="btn btn--style-secondary" href={link}>Open the app</a></div>
          <p>If you read this on a computer, choose “add” in the app and let it read this picture.</p>
          <svg viewBox={`-4 -4 ${picture.size + 8} ${picture.size + 8}`} role="img" aria-label="A picture for the app on the phone. The same stands below as text." shapeRendering="crispEdges"><path fill="#fff" d={`M-4-4h${picture.size + 8}v${picture.size + 8}H-4z`} /><path d={picture.path} /></svg>
          <p>If neither works, copy or type this text into the app as the key:</p>
          <p className="kd-letters">{letters.match(/.{4}/g)!.join(' ')}</p>
        </li>
        <li>
          <h2>Type what the app shows now</h2>
          <CodeBox code={code} label="The six figures" />
        </li>
      </ol>
      <div className="kd-answer"><Main busy={code.busy}>Finish</Main><Leave /></div>
      <p>Is there no phone at hand, or does it not work? An owner can switch the second step off again, under Settings, Site settings. If no owner can get in, whoever looks after the site does it. Your password stays.</p>
    </form>
  )
}

/** For somebody who is signed in, on the page of their own account. It stands inside the form of that page, so it is none itself. */
export function OwnStep({ app, id }: { app: string; id: number }) {
  const [what, setWhat] = useState<'spares' | 'off' | 'neither' | null>(null), [spares, setSpares] = useState<string[] | null>(null)
  const code = useCode(what === 'off' ? `/api/users/${id}/second-step/take-off` : '/api/users/second-step/spare-codes')
  const send = async () => { const said = await code.send(); if (said?.spares) setSpares(said.spares); else if (said) window.location.reload() }
  if (spares) return <Spares app={app} spares={spares} />
  if (!what || what === 'neither') return <div className="kd-answer"><Other ref={what ? focus : undefined} onClick={() => setWhat('spares')}>Ten new spare codes</Other><Other onClick={() => setWhat('off')}>I have a new phone</Other></div>
  return (
    <div className="kd-ask" ref={focusCode} onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).id === 'kd-code') { e.preventDefault(); void send() } }}>
      <p id="kd-why">{what === 'spares' ? 'The old ones count no longer once the new ones are made.' : 'This takes the second step off your account and signs you out on every other device, the old phone too. You set it up on the new one at your next sign-in.'} Type the code the app shows now, or a spare code.</p>
      <CodeBox code={code} label="Code" why="kd-why" />
      <div className="kd-answer"><Main type="button" busy={code.busy} onClick={send}>{what === 'spares' ? 'Make ten new ones' : 'Take it off'}</Main><Other onClick={() => setWhat('neither')} disabled={code.busy}>Leave it as it is</Other></div>
    </div>
  )
}

/** For an owner, on the page of somebody whose phone is lost. */
export function TakeOff({ id }: { id: number }) {
  const [asked, setAsked] = useState<boolean | null>(null), [busy, setBusy] = useState(false), [problem, setProblem] = useState('')
  const act = async () => {
    setBusy(true)
    try {
      const r = await fetch(`/api/users/${id}/second-step/take-off`, { method: 'POST', credentials: 'include' })
      if (r.ok) return window.location.reload()
      setProblem(((await r.json()) as Said).errors?.[0]?.message ?? 'This did not work. Try again in a moment.')
    } catch {
      setProblem('There is no connection. Try again in a moment.')
    }
    setBusy(false)
  }
  if (!asked) return <div className="kd-answer"><Other ref={asked === false ? focus : undefined} onClick={() => setAsked(true)}>The phone is lost</Other></div>
  return (
    <div className="kd-ask">
      <p tabIndex={-1} ref={focus}>Take the second step off this account? Do it only when you have spoken to this person yourself. It signs them out everywhere, on the lost phone too. After that their password lets them in, and they set it up on another phone.</p>
      <p role="alert">{problem}</p>
      <div className="kd-answer"><Main type="button" busy={busy} onClick={act}>Take it off</Main><Other onClick={() => setAsked(false)} disabled={busy}>Leave it as it is</Other></div>
    </div>
  )
}
