'use client'

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Entry, Found, Look } from '@/lib/look'
import { answer } from '@/lib/lookAnswer'
import { understood } from '@/lib/lookFor'
import { andList, langOf } from '@/lib/text'

type Result = Look & { words: string[]; aside: string[]; complete: boolean }
/** So many entries of a list stand open. The rest is folded away beneath them. */
const OPEN = 5
const entries = (n: number) => (n === 1 ? '1 entry' : `${n} entries`)
const quoted = (words: string[]) => andList(words.map((w) => `“${w}”`))

/** The links are plain ones in a new tab: this page stays as it is, and nothing is opened before somebody opens it. */
const Out = ({ to, children }: { to: string; children: string }) => <a href={to} target="_blank" rel="noreferrer" lang={langOf(children)}>{children}</a>

/** Payload names a page beneath a list after a single entry, and does so only once the page has been drawn. */
const useTitle = (title: string) => useLayoutEffect(() => {
  const name = () => { if (document.title !== title) document.title = title }
  const later = new MutationObserver(name)
  name()
  later.observe(document.head, { childList: true, subtree: true, characterData: true })
  return () => later.disconnect()
}, [title])

/** One entry that was found. Visitors can see an entry without seeing the person in it: a bride may allow her initials alone. */
export function One({ e, list, theirs, tick }: { e: Entry; list: string; theirs: boolean; tick: () => void }) {
  const ticked = e.mentions ? 'This person is mentioned here' : 'It is this person'
  const where = list === 'media' ? 'Everybody can see the photograph or film at' : e.seen ? 'Everybody can see it at' : 'Without this, everybody can see it at'
  return (
    <li>
      <Out to={e.href}>{e.title}</Out>
      {e.about ? <p>{e.about}</p> : null}
      {e.places.map((p, i) => <p key={i}><b>{p.name}:</b> <span lang={langOf(p.text)}>{p.text}</span>{e.open.length && !p.seen ? ' (only staff see this)' : ''}</p>)}
      {e.more ? <p>And in {e.more === 1 ? 'one more box' : `${e.more} more boxes`} of it.</p> : null}
      {e.open.length ? <p><b>{where}</b> {e.open.map((at) => <Out key={at} to={at}>{at === '/' ? 'the home page' : at}</Out>)}</p> : null}
      {(e.open.length || e.notes.length ? e.notes : ['Only staff can see it.']).map((note) => <p key={note}>{note}</p>)}
      {e.careful ? <p><strong>{e.careful}</strong></p> : null}
      <label><input type="checkbox" checked={theirs} onChange={tick} aria-label={`${ticked}: ${e.title}${e.about ? `. ${e.about}` : ''}`} /> {ticked}</label>
    </li>
  )
}

function List({ of: { list, name, href, count, closed, entries: here }, ticked, tick }: { of: Found; ticked: (e: Entry) => boolean; tick: (e: Entry) => void }) {
  const lines = (some: Entry[]) => <ul>{some.map((e) => <One key={e.id} e={e} list={list} theirs={ticked(e)} tick={() => tick(e)} />)}</ul>, more = count - closed - here.length
  return (
    <section className="kd-card">
      <h2>{name} <b>{count}</b></h2>
      {here.length ? lines(here.slice(0, OPEN)) : null}
      {here.length > OPEN ? <details><summary>Show {here.length - OPEN} more</summary>{lines(here.slice(OPEN))}</details> : null}
      {more > 0 ? <p>{entries(more)} more {more === 1 ? 'is' : 'are'} not shown here. Look with more words, the number or the address, or go through <Out to={href}>the list</Out>.</p> : null}
      {closed ? <p>{closed === count ? '' : 'And '}{entries(closed)} that only the owner can open. Ask the owner to look too.</p> : null}
    </section>
  )
}

/** The answer to the person, to copy. What is still missing stands out. */
function Letter({ theirs, look }: { theirs: Entry[]; look: Result }) {
  const text = useRef<HTMLDivElement>(null), [done, setDone] = useState({ letter: '', says: '' })
  const found = look.lists.reduce((n, l) => n + l.entries.length, 0)
  const letter = answer(theirs, { found, complete: look.complete, rest: look.lists.flatMap((l) => (l.rest ? [{ name: l.name, n: l.rest }] : [])), closed: look.lists.flatMap((l) => (l.closed ? [l.name] : [])), contact: look.contact, now: new Date() })
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(letter)
      setDone({ letter, says: 'Copied.' })
    } catch {
      window.getSelection()?.selectAllChildren(text.current!)
      setDone({ letter, says: 'This browser does not let the page copy. The text is marked now, so copy it by hand.' })
    }
  }
  return (
    <section className="kd-card">
      <h2>An answer to this person</h2>
      <p>First make sure that it is really this person who asks: call the number the house already has, not one given now.{found ? ' Then tick above what belongs to them. Two people can have the same name.' : ''}</p>
      <div className="kd-letter" ref={text}>{letter.split(/(\[[^\]]*\])/).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</div>
      <p>Fill in what stands in square brackets before you send it. Nothing is sent by the site.</p>
      <div className="kd-answer"><button type="button" className="btn btn--style-primary" onClick={copy}>Copy the answer</button><p role="status">{done.letter === letter ? done.says : ''}</p></div>
    </section>
  )
}

/**
 * Asks for a person and shows what was found. What is typed goes out in the body of the request and is kept nowhere: the
 * box has no name, so not even a browser in which the page is not ready yet puts it into an address.
 */
export function LookFor() {
  const box = useRef<HTMLInputElement>(null), ready = useSyncExternalStore(() => () => undefined, () => true, () => false)
  const [working, setWorking] = useState(false), [says, setSays] = useState(''), [result, setResult] = useState<Result | null>(null), [theirs, setTheirs] = useState<Entry[]>([])
  useTitle('Look for a person · Kirthi admin')
  const look = async (typed: string) => {
    const sought = understood(typed)
    setResult(null)
    if (typeof sought === 'string') return setSays(sought)
    setWorking(true)
    setSays('Looking in every list.')
    try {
      const r = await fetch('/api/enquiries/look', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ typed }) })
      const { errors, ...found } = (await r.json()) as Look & { errors?: { message?: string }[] }
      if (r.ok) {
        const n = found.lists.reduce((sum, l) => sum + l.count, 0)
        setResult({ ...found, words: sought.words, aside: sought.aside, complete: Boolean(sought.words.length && (sought.numbers.length || sought.addresses.length)) })
        // A whole number or an address belongs to one person, a name to many.
        setTheirs(found.lists.flatMap((l) => l.entries.filter((e) => e.sure)))
        setSays(n ? `Found ${entries(n)} in ${found.lists.length === 1 ? 'one list' : `${found.lists.length} lists`}.` : 'Nothing was found.')
      } else setSays(errors?.[0]?.message ?? 'The look could not be made. Try again later.')
    } catch {
      setSays('There is no connection. Try again in a moment.')
    }
    setWorking(false)
  }
  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); void look(box.current!.value) }}>
        <label htmlFor="look-for">Name, telephone number or e-mail address</label>
        <input id="look-for" ref={box} type="text" autoComplete="off" autoCapitalize="words" spellCheck={false} aria-describedby="look-kept" />
        <button type="submit" className="btn btn--style-primary" disabled={!ready || working}>{working ? 'Looking' : 'Look'}</button>
        <p id="look-kept">Type all three at once, as far as you know them. What you type is not kept. The record of changes only notes that you looked, and when.</p>
      </form>
      <p role="status" className="kd-says">{says}</p>
      {result ? (
        <>
          <p>{result.aside.length ? `Left aside, because it stands in too many names: ${quoted(result.aside)}. ` : ''}A name is found only as it is spelt. Look for other spellings too, also in Malayalam, and for the number and the e-mail address.</p>
          {result.lists.some((l) => l.entries.some((e) => !e.sure)) ? <p><strong>What is not ticked yet may belong to somebody else.</strong> Two people can have the same name. Compare the day and the number before you tick or delete anything.</p> : null}
          {!result.lists.length && result.words.length > 1 ? (
            <div className="kd-answer"><p>No entry holds all of these words. Look for one of them:</p>{result.words.map((w) => <button key={w} type="button" className="btn btn--style-secondary" onClick={() => { box.current!.value = w; void look(w) }}>{w}</button>)}</div>
          ) : null}
          {result.lists.map((l) => <List key={l.list} of={l} ticked={(e) => theirs.includes(e)} tick={(e) => setTheirs((t) => (t.includes(e) ? t.filter((x) => x !== e) : [...t, e]))} />)}
          <section className="kd-card">
            <h2>Where the site did not look</h2>
            <p>In the mailbox, in WhatsApp and the telephones, on paper, in lists on computers, and in backups. What is written inside a scanned paper and who can be seen in a photograph is not read either: only the file name and what staff have noted. Please look there yourself.</p>
            <p>What stands on a page of the site also stands in the lists that lead to it, in the file for AI assistants (/llms.txt), and for a while in what search engines have kept.</p>
          </section>
          <Letter theirs={result.lists.flatMap((l) => l.entries.filter((e) => theirs.includes(e)))} look={result} />
        </>
      ) : null}
    </>
  )
}
