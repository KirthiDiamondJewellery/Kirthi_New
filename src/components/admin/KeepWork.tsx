'use client'

import { ConfirmationModal, useConfig, useDocumentInfo, useField, useForm, useFormBackgroundProcessing, useFormModified, useFormProcessing, useFormSubmitted, useModal, useRouteTransition } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { type Boxes, plain, saves } from './InTurn'

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
/** The link behind a click that would leave the page, or nothing: another tab, a download, a place on this page, a link in a text that is being written. */
const leavingBy = (e: MouseEvent) => {
  const a = (e.target as Element | null)?.closest?.('a')
  if (!a?.href || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download') || a.isContentEditable) return null
  const to = new URL(a.href, window.location.href), here = window.location
  return !/^https?:$/.test(to.protocol) || (to.origin === here.origin && to.pathname === here.pathname && to.search === here.search) ? null : to.href
}

/**
 * When “Save” or “Publish” is refused, Payload takes what was typed for saved all the same (3.94.2): “Save” goes grey, nothing
 * is saved by itself any more, and whoever leaves is not asked. But the words are nowhere except on this screen, so the form is
 * told that they are still to be saved. Stands on every page of the admin; on those with drafts as a part of KeepWork.
 */
export function StillUnsaved() {
  const { setModified } = useForm()
  const modified = useFormModified(), refused = useFormSubmitted(), sending = useFormProcessing(), typed = useRef(false)
  useEffect(() => {
    if (sending) { typed.current ||= modified; return }
    if (typed.current && refused && !modified) setModified(true)
    typed.current = false
  }, [modified, refused, sending, setModified])
  return null
}

/**
 * While something is saved by itself the buttons beside it are grey, and a press on them was lost without a word: just when
 * somebody has typed the last letter and presses “Publish”. It is carried out as soon as that save is through. A grey button
 * hears nothing, so custom.scss lets the press through to the box around it. And a press takes a tenth of a second. When a save
 * began or ended just then, the button had one colour under the finger that came down and another under the one that let go, and
 * for a browser that is no press at all.
 */
function usePressedTooSoon(saving: boolean) {
  const pressed = useRef<HTMLButtonElement | null>(null), busy = useRef(saving)
  // In the same moment in which the button changes its colour, so that no press comes in between.
  useLayoutEffect(() => { busy.current = saving }, [saving])
  useEffect(() => { if (!saving) { pressed.current?.click(); pressed.current = null } }, [saving])
  useEffect(() => {
    let began: HTMLButtonElement | null = null, grey = false
    const under = (e: PointerEvent) => {
      const here = document.elementFromPoint(e.clientX, e.clientY), button = here?.closest('button') ?? here?.querySelector<HTMLButtonElement>(':scope > button:disabled')
      return button?.closest('.form-submit') ? button : null
    }
    const onDown = (e: PointerEvent) => { began = e.button ? null : under(e); grey = Boolean(began?.disabled && busy.current) }
    const onUp = (e: PointerEvent) => {
      const button = began
      began = null
      if (!button || button !== under(e)) return
      if (button.disabled && busy.current) pressed.current = button
      else if (grey) button.click()
    }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('pointerup', onUp, true)
    return () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('pointerup', onUp, true) }
  }, [])
}

/**
 * The admin saves what is typed as soon as the hands rest. Two things can still go wrong, and this looks after both.
 *
 * Whoever types the last word and at once presses a link, goes back, or turns to another app on the phone would lose that
 * word without a sign. Here it is saved first, and only when that fails is the person asked.
 *
 * And the same entry may stand open on a second screen. Each screen gives itself a name and sends it with every save, so
 * that the house rule in src/hooks/olderScreen.ts can tell a slow answer to this one from work done on the other.
 */
export function KeepWork() {
  const { id, collectionSlug, hasPublishedDoc, mostRecentVersionIsAutosaved, setMostRecentVersionIsAutosaved, setUnpublishedVersionCount, unpublishedVersionCount } = useDocumentInfo()
  const { config } = useConfig()
  const { getFields, setBackgroundProcessing, setModified, submit } = useForm()
  const modified = useFormModified(), saving = useFormBackgroundProcessing()
  const { openModal } = useModal()
  const { startRouteTransition } = useRouteTransition()
  const router = useRouter()
  const asking = `kd-leave-${useId()}`

  // This screen's own name. The form fills itself in once more just after it has appeared, and what was set before that is
  // lost without a sign: hence the wait. After “Unpublish” and “Revert to published” it is filled anew as well. And as soon
  // as there is something to save, the name is looked at again.
  const [name] = useState(() => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`)
  const [filled, setFilled] = useState(false)
  useEffect(() => { const soon = setTimeout(() => setFilled(true)); return () => clearTimeout(soon) }, [])
  const { errorMessage, value: sent, setValue } = useField<string>({ path: 'savedFrom' })
  useEffect(() => { if (filled && sent !== name) setValue(name, true) }, [filled, modified, name, sent, setValue])

  // Once a save was refused because another screen was newer, every further one will be. The reason stays until this page is opened again.
  const [refused, setRefused] = useState('')
  if (errorMessage && errorMessage !== refused) setRefused(errorMessage)
  else if (refused && !errorMessage && !modified) setRefused('')

  // What has never been on the site is still to be published. The admin counts nothing there, and the window for a plan would
  // begin with “Unpublish”: whoever only sets the day would find nothing on the site when it comes.
  useEffect(() => { if (id && !hasPublishedDoc && !unpublishedVersionCount) setUnpublishedVersionCount(1) }, [hasPublishedDoc, id, setUnpublishedVersionCount, unpublishedVersionCount])

  const save = async () => {
    // One after the other, so that an older save never lands last.
    for (let i = 0; i < 150 && now.current.saving; i++) await pause(100)
    if (!now.current.modified) return true
    // Without a connection there is nothing to try, and the browser's own “Failed to fetch” helps nobody.
    if (!navigator.onLine) return false
    setBackgroundProcessing(true)
    try {
      // The same as the admin's own saving in between.
      const answer = await submit({
        acceptValues: { overrideLocalChanges: false }, action: `${config.routes.api}/${collectionSlug}/${id}?autosave=true&depth=0&draft=true&fallback-locale=null`, method: 'PATCH',
        context: { getDocPermissions: false, incrementVersionCount: !mostRecentVersionIsAutosaved }, disableFormWhileProcessing: false, disableSuccessStatus: true, overrides: { _status: 'draft' }, skipValidation: true,
      })
      const arrived = Boolean((answer as { res?: Response } | undefined)?.res?.ok)
      if (arrived && !mostRecentVersionIsAutosaved) { setMostRecentVersionIsAutosaved(true); setUnpublishedVersionCount((n) => n + 1) }
      return arrived
    } finally {
      setBackgroundProcessing(false)
    }
  }
  // What the listeners below need to know at the moment something happens, not at the moment they were set up.
  const now = useRef({ modified, saving, save, asking, refused }), leaving = useRef(''), givenUp = useRef(false)
  useEffect(() => { now.current = { modified, saving, save, asking, refused } })
  usePressedTooSoon(saving)
  // “Publish” was pressed right after the last letter, and refused. The admin's own saving found the form busy and does not come
  // back, so the letters go into the draft from here, once. Where another screen is newer, that would be refused as well.
  const failed = useFormSubmitted(), [left, setLeft] = useState(false)
  if (left && !modified) setLeft(false)
  useEffect(() => {
    if (!modified || !(failed || left)) return
    const soon = setTimeout(() => { if (!now.current.refused) void now.current.save() }, 1000)
    return () => clearTimeout(soon)
  }, [failed, left, modified])

  // On a slow line two saves can be on their way at once, and the end of the second took everything for saved that had been typed
  // during both (Payload 3.94.2): “Save Draft” went grey, nobody who left was asked, and the words stood on this screen alone. So
  // after every save what was sent is compared with what stands in the boxes by then, and only that says whether something is left.
  useEffect(() => {
    const hear = (had: Boxes) => {
      if (had.savedFrom?.value !== name) return
      const more = Object.entries(getFields()).some(([path, box]) => plain(box.value) !== plain(had[path]?.value))
      // Where the form called it saved, the admin's own saving may not come back for it.
      if (more && !now.current.modified) setLeft(true)
      setModified(more)
    }
    saves.add(hear)
    return () => { saves.delete(hear) }
  }, [getFields, name, setModified])

  const go = useCallback((href: string) => { givenUp.current = true; startRouteTransition(() => router.push(href)) }, [router, startRouteTransition])

  useEffect(() => {
    const open = () => !givenUp.current && (now.current.modified || now.current.saving)
    const onClick = async (e: MouseEvent) => {
      const href = open() ? leavingBy(e) : null
      if (!href) return
      e.preventDefault()
      e.stopPropagation()
      if (await now.current.save()) return go(href)
      leaving.current = href
      openModal(now.current.asking)
    }
    const onUnload = (e: BeforeUnloadEvent) => { if (open()) e.preventDefault() }
    const saveNow = () => { if (now.current.modified && !now.current.saving && !givenUp.current) void now.current.save() }
    const onHidden = () => { if (document.visibilityState === 'hidden') saveNow() }
    document.addEventListener('click', onClick, true)
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('beforeunload', onUnload)
    window.addEventListener('online', saveNow)
    return () => {
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('beforeunload', onUnload)
      window.removeEventListener('online', saveNow)
      // The page goes in a way that was not a link: back, or a panel that is closed.
      saveNow()
    }
  }, [go, openModal])

  const late = useLate(modified && !saving, `/${collectionSlug}/${id}?draft=true&depth=0&select[updatedAt]=true`)
  return (
    <>
      <StillUnsaved />
      {refused ? <p className="kd-unsaved" role="alert">{refused}</p>
        : late ? <p className="kd-unsaved" role="status">{LATE[late]}</p> : null}
      <ConfirmationModal
        modalSlug={asking} heading="Leave without saving?" body="What you typed last could not be saved. Stay on this page to try again, or to copy it."
        cancelLabel="Stay on this page" confirmLabel="Leave without it" onConfirm={() => go(leaving.current)}
      />
    </>
  )
}

const LATE = {
  offline: 'No connection. What you typed is saved as soon as it is back. Leave this page open.',
  signedOut: 'You are no longer signed in, so nothing is saved. Sign in again in another tab, then press “Save Draft” here.',
  gone: 'This entry has been deleted, so nothing can be saved here any more. Copy what you have typed.',
  unknown: 'The last change is not saved yet. Try “Save Draft”.',
}
type Late = keyof typeof LATE

/** Whether something has been waiting to be saved for a while although nobody is typing, and what keeps it, if the site can say. */
function useLate(waiting: boolean, entry: string): Late | null {
  const { config: { routes: { api } } } = useConfig()
  const [late, setLate] = useState<Late | null>(null)
  useEffect(() => {
    if (!waiting) return
    let typed = Date.now(), asked = false
    const onKey = () => { typed = Date.now() }
    const ask = async (): Promise<Late> => {
      const me = await fetch(`${api}/users/me`)
      if (me.ok && !((await me.json()) as { user?: unknown }).user) return 'signedOut'
      return (await fetch(`${api}${entry}`)).status === 404 ? 'gone' : 'unknown'
    }
    const clock = setInterval(() => {
      const quiet = Date.now() - typed >= 4000
      if (!quiet || !navigator.onLine) { asked = false; return setLate(quiet ? 'offline' : null) }
      if (asked) return
      asked = true
      setLate('unknown')
      ask().then((why) => { if (asked) setLate(why) }, () => null)
    }, 1000)
    document.addEventListener('input', onKey, true)
    return () => { asked = false; document.removeEventListener('input', onKey, true); clearInterval(clock); setLate(null) }
  }, [api, entry, waiting])
  return waiting ? late : null
}
export default KeepWork
