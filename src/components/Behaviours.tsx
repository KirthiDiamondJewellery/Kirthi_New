'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useLayoutEffect } from 'react'

/** Where a visitor types. The field that people cannot see lies deeper, and what a browser extension puts there stays out of the other form. */
const FIELD = '.ask form > label'
/** What a visitor has typed into the request form and not sent yet. The form in the sheet and the one on the contact page are the same request, and the words stay when the page changes. */
let typed: Record<string, string> = {}
const fill = () => document.querySelectorAll<HTMLFormElement>('.ask form').forEach((form) => { for (const name in typed) { const f = form.elements.namedItem(name) as HTMLInputElement | null; if (f) f.value = typed[name] } })

/**
 * From page to page: where and when the last tap was and which window was open then, until when another one there does not count, which
 * page is shown, the link by which each page was left, whether this is the way back, when a page was asked for and when a window was
 * opened, on which page and how far down, the timer that shuts the menu when the chosen page is slow to come, and what Next.js has
 * written into the browser's history for the address at which the last tap was. On the way back also how far down the page was when
 * it was left.
 */
const way = { x: 0, y: 0, at: 0, open: undefined as string | undefined, deaf: 0, asked: 0, shown: 0, stood: ['', 0] as [string, number], page: '', by: {} as Record<string, string | null>, back: false, menu: undefined as ReturnType<typeof setTimeout> | undefined, entry: ['', null] as [string, unknown], down: undefined as number | undefined }

/**
 * The site's interactions, kept small and free of libraries: the menu and the enquiry sheet, the swipe
 * gallery and its zoom viewer, the compare slider and the scroll thread.
 * Everything here improves a page that already works without it.
 */
export function Behaviours() {
  const path = usePathname()

  // Once: listeners that live on the document.
  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)

    const root = document.documentElement
    /** Whether the last thing used was a finger or a mouse. The ring that shows where the keyboard is stays away then (styles.css). */
    const byHand = (is: boolean) => root.toggleAttribute('data-touched', is)

    const show = (d: HTMLDialogElement) => {
      root.style.setProperty('--room', `${innerWidth - root.clientWidth}px`)
      delete d.dataset.closing
      way.shown = performance.now()
      way.stood = [location.href, scrollY]
      d.showModal()
      goOn()
    }
    const close = (d: HTMLDialogElement | null) => {
      if (!d?.open || 'closing' in d.dataset) return
      if (reduce) return d.close()
      d.dataset.closing = ''
      const panel = $('.panel', d) ?? d
      // Hand the panel back to the stylesheet, so the closing movement starts from where the finger left it.
      panel.style.transform = ''
      // At the end of its own movement (a button in it has movements too), or after a while when there was none. What is left over must not shut the window that is opened next.
      const done = (e?: Event) => {
        if (e && e.target !== panel) return
        clearTimeout(late)
        panel.removeEventListener('transitionend', done)
        if (!('closing' in d.dataset)) return
        delete d.dataset.closing
        d.close()
      }
      const late = setTimeout(done, 400)
      panel.addEventListener('transitionend', done)
      // At a second Escape the browser itself shuts it, at once.
      d.addEventListener('close', () => { delete d.dataset.closing }, { once: true })
    }

    /** Gives up after a while. Made by hand, because on phones that do not know AbortSignal.timeout the button would be dead. */
    const within = (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal }

    // The signed time a form carries. A weak line may lose it, so it is asked for until it comes, as long as the sheet is open or the form stands on the page. Never on sending: it would say that the form was opened only then.
    let again: ReturnType<typeof setTimeout> | undefined
    const stamp = async (form: HTMLFormElement) => {
      clearTimeout(again)
      const t = form.elements.namedItem('t') as HTMLInputElement
      if (t.value || !(form.closest('dialog')?.open ?? form.isConnected)) return
      t.value = await fetch('/enquire/stamp', { signal: within(4000) }).then((r) => (r.ok ? r.text() : '')).catch(() => '')
      again = setTimeout(stamp, 5000, form)
    }

    /** Marks a field with the sentence about it, or takes both away. */
    const mark = (field: Element, says = '') => {
      const line = field.closest('label')?.querySelector('.wrong')
      if (line) line.textContent = says
      if (says) field.setAttribute('aria-invalid', 'true'); else field.removeAttribute('aria-invalid')
    }
    /** The thanks take the place of the form, or the form comes back. */
    const thank = (ask: HTMLElement, sent: boolean) => { $('form', ask)!.hidden = sent; $('.sent', ask)!.hidden = !sent }

    /** The gallery whose "Previous" or "Next" was pressed last, the picture that led to, and when. */
    let turned: { track?: HTMLElement; to: number; at: number } = { to: 0, at: 0 }
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement
      const opener = t.closest<HTMLElement>('[data-open]')
      if (opener) {
        const d = document.getElementById(opener.dataset.open!) as HTMLDialogElement | null
        if (!d?.showModal) return
        e.preventDefault()
        if (d.open) return
        // From the menu to the sheet: the menu makes room, and the keyboard finds its way back to the Menu button afterwards.
        opener.closest('dialog')?.close()
        // On Contact the form stands on the page, so the button leads there. A second copy would lie over the first.
        const own = d.id === 'enquire' && $('main .ask')
        if (own) {
          if ($('form', own)!.hidden) { thank(own, false); void stamp($<HTMLFormElement>('form', own)!) }
          own.tabIndex = -1
          own.focus({ preventScroll: true })
          return own.scrollIntoView()
        }
        show(d)
        const form = $<HTMLFormElement>('.ask form', d)
        if (!form) return
        const piece = opener.dataset.context === 'piece', context = piece ? `Enquiry: ${$('[data-piece-name]')?.dataset.pieceName ?? 'a piece'}` : opener.dataset.context
        const set = (name: string, value = '') => { (form.elements.namedItem(name) as HTMLInputElement).value = value }
        set('context', context); set('page', location.pathname); set('piece', piece ? $('[data-piece-id]')?.dataset.pieceId : '')
        const out = $('[data-context-out]', d)
        if (out) out.textContent = context ?? ''
        // On the page of a boutique the request is for that boutique, unless the visitor has chosen for themselves.
        const shop = form.elements.namedItem('boutique') as HTMLSelectElement | null
        if (shop) { shop.value = $('main [data-boutique]')?.dataset.boutique ?? ''; if (shop.selectedIndex < 0) shop.value = '' }
        fill()
        const words = piece ? $('[data-ask]')?.dataset.ask : ''
        d.querySelectorAll<HTMLAnchorElement>('a[data-chat]').forEach((a) => { a.search = words ? `?text=${encodeURIComponent(words)}` : '' })
        return void stamp(form)
      }
      const closer = t.closest('[data-close]')
      if (closer) { e.preventDefault(); return close(closer.closest('dialog')) }
      if (t instanceof HTMLDialogElement && t.open) return close(t)
      // "Contact" on the contact page leads somebody who has been thanked there to a new form. By itself the page would stay as it is.
      const ask = t.closest('a[href="/contact"]') && $('main .ask')
      if (ask && $('form', ask)!.hidden) { thank(ask, false); ask.scrollIntoView() }
      // The menu stays until the chosen page lies beneath it (see the end), so that the old one is not seen once more. When that takes long, it goes all the same.
      const entry = t.closest<HTMLAnchorElement>('dialog:is(.menu, .kinds) a[href]')
      if (entry) {
        clearTimeout(way.menu)
        way.menu = setTimeout(() => entry.closest('dialog')!.close(), e.defaultPrevented && entry.pathname !== location.pathname ? 1000 : 0)
        return
      }
      const turn = t.closest<HTMLElement>('.gallery [data-turn]')
      if (turn) {
        const track = $('.gallery-track', turn.closest('.gallery')!)!, n = track.childElementCount
        // Pressed again while the pictures are still moving, it goes on from where they are going, not from where they are.
        const from = turned.track === track && e.timeStamp - turned.at < 1000 ? turned.to : Math.round(track.scrollLeft / track.clientWidth)
        turned = { track, to: (from + Number(turn.dataset.turn) + n) % n, at: e.timeStamp }
        return track.scrollTo({ left: turned.to * track.clientWidth, behavior: reduce ? 'instant' : 'smooth' })
      }
      const zoom = t.closest<HTMLElement>('[data-zoom]')
      if (zoom) openViewer(zoom)
    }
    const onKey = (e: KeyboardEvent) => {
      byHand(false)
      tab = e.key === 'Tab'
      const t = e.target as HTMLElement
      const z = t.closest?.<HTMLElement>('[data-zoom]')
      if (z && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openViewer(z) }
      // A link that is announced as a button answers to the space bar like one.
      const button = e.key === ' ' && t.closest?.<HTMLElement>('a[role="button"]')
      if (button) { e.preventDefault(); if (!e.repeat) button.click() }
    }
    // Before anybody else hears of it. Somebody who taps everything twice must not press what has only just arrived under the finger:
    // what the first tap has opened or laid bare, or the page it led to. A press of a key says 0 here and always counts.
    const onTap = (e: MouseEvent) => {
      const { clientX: x, clientY: y, timeStamp: at } = e, open = $('dialog[open]')?.id
      byHand(e.detail > 0)
      if (history.state) way.entry = [location.href, history.state]
      if (e.detail) {
        const twice = at - way.at < 500 && open !== way.open, early = at < way.deaf || (!way.back && location.pathname !== way.page)
        if ((twice || early) && Math.hypot(x - way.x, y - way.y) < 24) { e.preventDefault(); return e.stopImmediatePropagation() }
        Object.assign(way, { x, y, at, open })
      }
      way.back = false
      const link = (e.target as HTMLElement).closest?.('a[href]:not([data-open], [data-close])')
      if (!link) return
      way.asked = at
      if (link.closest('main')) way.by[location.pathname] = link.getAttribute('href')
      // How far down the page is, for whoever comes back to it.
      if (history.state) history.replaceState({ ...history.state, down: scrollY }, '')
    }
    // Whoever goes back has tapped nothing on the page that comes, and the next tap counts at once.
    const onBack = (e: PopStateEvent) => { Object.assign(way, { back: true, deaf: 0, down: e.state?.down }) }
    // For a jump to a place in the same page the browser makes an entry of its own, which Next.js does not know. Whoever came back to it
    // from another page saw the address change and the page stay. So it gets what stands in the entry the jump was made from.
    const onJump = (e: HashChangeEvent) => { if (!history.state && e.oldURL === way.entry[0]) history.replaceState(way.entry[1], '') }
    const onCancel = (e: Event) => { if (e.target instanceof HTMLDialogElement) { e.preventDefault(); close(e.target) } }

    // A request goes out without leaving the page. What was typed stays until it has arrived, and what is wrong is said where it is.
    const onSubmit = async (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement, ask = form.closest<HTMLElement>('.ask')
      if (!ask) return
      e.preventDefault()
      const button = $('[type="submit"]', form)!, status = $('[role="status"]', form)!, label = button.textContent
      if (button.hasAttribute('aria-disabled')) return
      const fieldsOf = (box: ParentNode) => [...$<HTMLFormElement>('form', box)!.elements] as HTMLInputElement[]
      // What is added now would not go with it, and would be gone with the thanks.
      const still = (on: boolean) => fieldsOf(ask).forEach((f) => { f.readOnly = on })
      // Not "disabled", which would take the keyboard away from the button.
      button.setAttribute('aria-disabled', 'true')
      button.textContent = status.textContent = 'Sending'
      $('[data-errors]', form)!.textContent = ''
      $('.errors', form)?.setAttribute('hidden', '')
      still(true)
      const answer = await fetch('/enquire', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))), signal: within(20_000) })
        .then((r) => r.json() as Promise<{ ok?: boolean; errors?: Record<string, string> } | null>).catch(() => null)
      still(false)
      button.removeAttribute('aria-disabled')
      button.textContent = label
      status.textContent = ''
      // Whoever has left the contact page meanwhile reads the answer in the sheet, when it opens the next time.
      const here = ask.isConnected ? ask : ($('main .ask') ?? $('dialog .ask')!), fields = fieldsOf(here), note = $('[data-errors]', here)!, errors = answer?.errors
      if (answer?.ok || errors) fields.forEach((f) => mark(f, errors?.[f.name]))
      if (answer?.ok) {
        thank(here, true)
        typed = {}
        document.querySelectorAll<HTMLFormElement>('.ask form').forEach((f) => f.reset())
        // The next request gets a time stamp of its own.
        ;(form.elements.namedItem('t') as HTMLInputElement).value = ''
        $('.sent', here)!.focus()
      } else if (errors) {
        note.textContent = Object.entries(errors).filter(([name]) => !form.elements.namedItem(name)).map(([, says]) => says).join(' ')
        fields.find((f) => errors[f.name])?.focus()
      } else note.textContent = 'This could not be sent. Please check your connection, or call the boutique.'
      // It stands under the button, where the bar would cover it on a small phone.
      if (note.textContent) note.scrollIntoView({ block: 'nearest' })
    }

    // What was said about a request has been read when its sheet closes. An answer that comes only afterwards waits for the next opening.
    const onClose = (e: Event) => {
      clearTimeout(way.menu)
      const ask = $('.ask', e.target as HTMLElement)
      if (!ask) return
      // An iPhone pushes the page about beneath the sheet, to make room for the keyboard, and leaves it there.
      if (way.stood[0] === location.href) scrollTo({ top: way.stood[1], behavior: 'instant' })
      thank(ask, false)
      $('[data-errors]', ask)!.textContent = ''
      ask.querySelectorAll('[aria-invalid]').forEach((f) => mark(f))
      fill()
    }

    // Viewer: pinch, double-tap or scroll to come nearer, always to the point that was touched; drag to move. The keyboard can do the same.
    // It goes through the pictures of a gallery, or else of the whole page, and leaves the page at the one seen last.
    /** Whether the last key pressed was the one that moves on. */
    let tab = false
    /** In a story told while scrolling a picture is uncovered once its step has come up. Whoever reaches it by key, or through the large view, is taken to its step, and on to a link that stands beneath many words. */
    const toStep = (el: Element) => {
      const li = el.closest('[data-held] > li')
      if (li && (li.previousElementSibling || li.getBoundingClientRect().top < 0)) { li.scrollIntoView(); el.scrollIntoView({ block: 'nearest' }) }
      return li
    }
    const viewer = document.getElementById('viewer') as HTMLDialogElement | null
    let inView: HTMLElement | undefined
    function openViewer(from: HTMLElement) {
      if (!viewer) return
      const stage = $('.viewer-stage', viewer)!, img = $('.viewer-img', viewer)!
      const write = (part: string, words = '') => { $(`.viewer-${part}`, viewer)!.textContent = words }
      const all = [...from.closest('.gallery, main')!.querySelectorAll<HTMLElement>('[data-zoom]')]
      const pts = new Map<number, PointerEvent>()
      /** Where the fingers are: the point in the middle of the first two, and how far those are apart. */
      const grip = () => { const [a, b = a] = [...pts.values()]; return { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2, apart: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1 } }
      let place = all.indexOf(from), ratio = 1, s = 1, x = 0, y = 0, lastTap = 0
      let start = { clientX: 0, clientY: 0, apart: 1 }, last = start
      const draw = (animate: boolean, dx = x) => {
        img.style.transition = animate && !reduce ? 'transform 220ms cubic-bezier(0.23,1,0.32,1)' : 'none'
        img.style.transform = `translate(${dx}px, ${y}px) scale(${s})`
      }
      /** The picture stands whole in the stage. Enlarged, it moves as far as something of it lies outside, and no further. */
      const apply = (animate: boolean) => {
        const { clientWidth: w, clientHeight: h } = stage, wide = Math.min(w, h * ratio)
        const maxX = Math.max(0, (wide * s - w) / 2), maxY = Math.max(0, ((wide / ratio) * s - h) / 2)
        x = Math.max(-maxX, Math.min(maxX, x)); y = Math.max(-maxY, Math.min(maxY, y))
        write('zoom', Math.round(s * 100) + '%')
        draw(animate)
      }
      /** Changes the size and keeps what lies under the given point of the screen where it is. */
      const zoom = (to: number, at?: { clientX: number; clientY: number }, animate = false) => {
        const r = stage.getBoundingClientRect(), n = Math.max(1, Math.min(4, to))
        const px = at ? at.clientX - r.left - r.width / 2 : 0, py = at ? at.clientY - r.top - r.height / 2 : 0
        x = px - ((px - x) * n) / s; y = py - ((py - y) * n) / s; s = n
        apply(animate)
      }
      const turn = (by: number) => {
        place = (place + by + all.length) % all.length
        const el = all[place], small = $<HTMLImageElement>('img', el), full = new Image()
        inView = el
        if (by && !toStep(el)) el.scrollIntoView({ block: 'nearest', inline: 'center' })
        ratio = small?.naturalWidth ? small.naturalWidth / small.naturalHeight : 0.8
        // Beneath it lies its blurred stand-in, so the viewer is not empty when it is opened before the picture has come.
        img.style.backgroundImage = `url("${small?.currentSrc || el.dataset.zoom}"), ${getComputedStyle(el).backgroundImage}`
        // The large version takes its place when it has come, unless another picture is shown by then.
        full.onload = () => { if (inView === el) { ratio = full.naturalWidth / full.naturalHeight; img.style.backgroundImage = `url("${full.src}")` } }
        full.src = el.dataset.zoom!
        write('caption', el.dataset.caption); write('credit', el.dataset.credit); write('count', all.length > 1 ? `${place + 1} of ${all.length}` : '')
        s = 1; x = y = 0
        apply(false)
      }
      viewer.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach((b) => { b.hidden = all.length < 2; b.onclick = () => turn(Number(b.dataset.turn)) })
      // Whenever a finger is laid down or lifted, the movement starts anew from where the fingers are, so that nothing jumps.
      const hold = () => { if (pts.size) start = last = grip() }
      stage.onpointerdown = (e) => {
        stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); hold()
        if (pts.size > 1) return
        // Phones leave a hand about as much time between two taps. A third one begins anew.
        const second = e.timeStamp - lastTap < 400
        if (second) zoom(s > 1 ? 1 : 2.5, e, true)
        lastTap = second ? 0 : e.timeStamp
      }
      // An iPhone tells the page the first of two quick taps alone, and then that there were two. Every other browser has told both by then.
      stage.ondblclick = (e) => { if (lastTap) zoom(s > 1 ? 1 : 2.5, e, true); lastTap = 0 }
      stage.onpointermove = (e) => {
        if (!pts.has(e.pointerId)) return
        pts.set(e.pointerId, e)
        const now = grip()
        if (s === 1 && pts.size === 1) draw(false, all.length > 1 ? now.clientX - start.clientX : 0)
        else { x += now.clientX - last.clientX; y += now.clientY - last.clientY; zoom((s * now.apart) / last.apart, now) }
        last = now
      }
      stage.onpointerup = stage.onpointercancel = (e) => {
        const across = last.clientX - start.clientX
        if (Math.abs(across) > 10) lastTap = 0
        pts.delete(e.pointerId)
        // The whole picture, pushed aside with one finger, makes room for the next.
        if (s === 1 && !pts.size) { if (e.type === 'pointerup' && all.length > 1 && Math.abs(across) > 60) turn(across < 0 ? 1 : -1); else apply(true) }
        hold()
      }
      stage.onwheel = (e) => { e.preventDefault(); zoom(s - e.deltaY * 0.004, e) }
      viewer.onkeydown = (e) => {
        const step = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key]
        if (step && s === 1) { if (step[0] && all.length > 1) turn(step[0] < 0 ? 1 : -1) } else if (step) { x += step[0]; y += step[1]; apply(true) } else if (e.key === '+' || e.key === '=') zoom(s * 1.5, undefined, true)
        else if (e.key === '-') zoom(s / 1.5, undefined, true)
        else if (e.key === '0') zoom(1, undefined, true)
        else return
        e.preventDefault()
      }
      viewer.onclose = () => all[place].focus({ preventScroll: true })
      show(viewer)
      turn(0)
    }

    // Sheet: follows the finger exactly, and closes on distance or speed. On a wide screen it stands at the side and has a word to press.
    const sheet = $<HTMLDialogElement>('#enquire'), beneath = $('.beneath')
    /** The page goes on beneath the sheet in its colour (styles.css), also when the phone pushes the page about to make room for the keyboard. */
    const goOn = () => { if (sheet?.open && beneath) beneath.style.top = `${sheet.getBoundingClientRect().bottom - root.getBoundingClientRect().top}px` }
    /** The sheet under the finger. There is more than one: a page can bring its own. */
    let held: HTMLDialogElement | null = null, startY = 0, lastY = 0, lastT = 0, v = 0
    const panelOf = (d: HTMLElement) => $('.panel', d)!
    const down = (e: PointerEvent) => { const grip = (e.target as HTMLElement).closest?.('.sheet-grip'); if (!grip || matchMedia('(min-width: 900px)').matches) return; held = grip.closest('dialog')!; startY = lastY = e.clientY; lastT = e.timeStamp; v = 0; grip.setPointerCapture(e.pointerId); held.dataset.dragging = '' }
    const move = (e: PointerEvent) => { if (!held) return; const dy = e.clientY - startY; v = (e.clientY - lastY) / (e.timeStamp - lastT || 16); lastY = e.clientY; lastT = e.timeStamp; panelOf(held).style.transform = `translateY(${dy < 0 ? dy * 0.2 : dy}px)` }
    const up = (e: PointerEvent) => { if (!held) return; const d = held, panel = panelOf(d); held = null; delete d.dataset.dragging; if (e.clientY - startY > panel.offsetHeight * 0.35 || v > 0.6) close(d); else panel.style.transform = '' }

    const onInput = (e: Event) => {
      const r = e.target as HTMLInputElement; const c = r.closest<HTMLElement>('.compare'); if (c) c.style.setProperty('--split', r.value + '%')
      if (!r.closest(FIELD)) return
      typed[r.name] = r.value
      mark(r)
      // The line above the form points to what is marked, so it goes with the last mark. What it says about the whole request stays.
      const above = $('.errors[data-marked]', r.form!)
      if (above && !$('[aria-invalid]', r.form!)) above.hidden = true
    }

    const thread = $('.thread')
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        // On the line itself. A value of the whole page would have the browser look through the styles of everything in it, in every frame.
        if (thread) thread.style.transform = `scaleX(${(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)).toFixed(4)})`
        goOn()
      })
    }
    const onTrack = (e: Event) => {
      const track = e.target as HTMLElement
      if (!track.classList?.contains('gallery-track')) return
      const count = track.parentElement?.querySelector('[data-count]')
      if (count) count.textContent = String(Math.round(track.scrollLeft / track.clientWidth) + 1)
    }
    // The browser lets an entry that is half in sight stay so when the Tab key reaches it.
    const onFocus = (e: FocusEvent) => { const t = e.target as HTMLElement; if (t.matches('.strip > :focus-visible')) t.scrollIntoView({ block: 'nearest', inline: 'start' }); else if (tab && t.matches(':focus-visible')) toStep(t) }

    document.addEventListener('click', onClick); document.addEventListener('keydown', onKey); document.addEventListener('cancel', onCancel, true); document.addEventListener('close', onClose, true)
    document.addEventListener('submit', onSubmit); document.addEventListener('input', onInput); document.addEventListener('scroll', onTrack, { capture: true, passive: true }); document.addEventListener('focusin', onFocus)
    document.addEventListener('pointerdown', down); document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up)
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); addEventListener('click', onTap, true); addEventListener('popstate', onBack); addEventListener('hashchange', onJump)
    return () => {
      document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); document.removeEventListener('cancel', onCancel, true); document.removeEventListener('close', onClose, true)
      document.removeEventListener('submit', onSubmit); document.removeEventListener('input', onInput); document.removeEventListener('scroll', onTrack, true); document.removeEventListener('focusin', onFocus)
      document.removeEventListener('pointerdown', down); document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up)
      removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); removeEventListener('click', onTap, true); removeEventListener('popstate', onBack); removeEventListener('hashchange', onJump)
    }
  }, [])

  // On the way back, before anything is drawn: the page stands where it was left. The browser sees to that itself, and more closely, for a page
  // that this tab still holds. One that has to be fetched, because the phone had thrown the tab away meanwhile, comes too late for it: by then
  // it has moved the page before instead.
  useLayoutEffect(() => { if (way.back && way.down !== undefined && way.page !== path) scrollTo({ top: way.down, behavior: 'instant' }) }, [path])

  // Once: a picture that was lost on its way is asked for again, after 2 seconds, 4, 8, 16 and 32, and at once when the line is back.
  // Until it comes, what stands beneath it is seen, and not the browser's sign for a broken picture (styles.css).
  useEffect(() => {
    const ask = (img: HTMLImageElement) => { if (img.isConnected && img.complete && img.dataset.lost) img.src = img.getAttribute('src')! }
    const lose = (img: HTMLImageElement) => { const n = Number(img.dataset.lost ?? 0) + 1; img.dataset.lost = String(n); if (n < 6) setTimeout(ask, 1000 * 2 ** n, img) }
    const onLost = (e: Event) => { if (e.target instanceof HTMLImageElement) lose(e.target) }
    const onCome = (e: Event) => { if (e.target instanceof HTMLImageElement) delete e.target.dataset.lost }
    const onLine = () => document.querySelectorAll<HTMLImageElement>('img[data-lost]').forEach((img) => { img.dataset.lost = '0'; ask(img) })
    // Some may have been lost before this script was there.
    for (const img of document.images) if (img.complete && !img.naturalWidth && img.currentSrc) lose(img)
    document.addEventListener('error', onLost, true); document.addEventListener('load', onCome, true); addEventListener('online', onLine)
    return () => { document.removeEventListener('error', onLost, true); document.removeEventListener('load', onCome, true); removeEventListener('online', onLine) }
  }, [])

  // On every page: nothing of the page before stays open, and the current menu entry is marked. Nothing fades in as you scroll.
  useEffect(() => {
    clearTimeout(way.menu)
    const windows = document.querySelectorAll<HTMLDialogElement>('dialog[open]')
    // One that was opened while this page was still on its way does stay: somebody may be writing in it.
    const stays = windows.length > 0 && !way.back && way.shown > way.asked
    if (!stays) windows.forEach((d) => d.close())
    // The keyboard and a screen reader go on at the heading of the new page, or at the place the link names, and on the way back at the link that led away.
    if (!stays && way.page && way.page !== location.pathname) {
      if (!way.back) way.deaf = performance.now() + 500
      const led = way.back && [...document.querySelectorAll<HTMLElement>('main a[href]')].find((a) => a.getAttribute('href') === way.by[location.pathname])
      // A link in a window that is shut again cannot be reached, the button that opens it can.
      const shut = led && led.closest('dialog:not([open])')?.id
      const to = (shut ? document.querySelector<HTMLElement>(`main [data-open="${shut}"]`) : led) || document.getElementById(location.hash.slice(1)) || document.querySelector<HTMLElement>('main h1')
      if (to && !led) to.tabIndex = -1
      to?.focus({ preventScroll: true })
    }
    way.page = location.pathname
    document.querySelectorAll<HTMLAnchorElement>('dialog.menu a[href]').forEach((a) => {
      const to = a.getAttribute('href')!
      const here = to === path ? 'page' : to !== '/' && path.startsWith(to + '/') ? 'true' : null
      if (here) a.setAttribute('aria-current', here); else a.removeAttribute('aria-current')
    })
    // Words that were typed before this script was there, or that the browser has brought back, count as well.
    document.querySelectorAll<HTMLInputElement>(`main ${FIELD} > :is(input, textarea)`).forEach((f) => { if (f.value) typed[f.name] ??= f.value })
    fill()
    // A tap on Menu, or on “Choose a kind”, before this script was there has changed the address, and that alone has shown what it opens (styles.css). From now on it is opened here. What Next.js has written into the entry stays in it, or the way back would end at the next page.
    const early = ['#menu', '#kinds'].includes(location.hash) && document.querySelector<HTMLElement>(`:is(header, main) [data-open="${location.hash.slice(1)}"]`)
    if (early) { history.replaceState(history.state, '', location.pathname + location.search); early.click() }
    document.documentElement.dataset.ready = ''
    dispatchEvent(new Event('scroll'))
    // The main buttons of the page itself, between the bar and the dock. While one is in sight, the dock steps back (styles.css).
    const seen = new Set<Element>()
    const own = (is: boolean) => document.documentElement.toggleAttribute('data-own-button', is)
    const watch = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); own(seen.size > 0) }, { rootMargin: '-60px 0px -72px' })
    document.querySelectorAll('main .btn.primary[data-open="enquire"], main #buy .btn.primary').forEach((b) => watch.observe(b))
    // In a story told while scrolling the next pictures are cut off until their turn comes, and a browser fetches nothing that is cut off. So they are fetched when the section comes near, all of them.
    const near = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) { near.unobserve(e.target); e.target.querySelectorAll('img').forEach((i) => { i.loading = 'eager' }) } }, { rootMargin: '100% 0px' })
    document.querySelectorAll('.steps[data-held]').forEach((s) => near.observe(s))
    return () => { watch.disconnect(); near.disconnect(); own(false) }
  }, [path])

  return null
}
