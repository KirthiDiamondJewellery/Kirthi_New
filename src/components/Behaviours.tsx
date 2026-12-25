'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

/** Where a visitor types. The field that people cannot see lies deeper, and what a browser extension puts there stays out of the other form. */
const FIELD = '.ask form > label'
/** What a visitor has typed into the request form and not sent yet. The form in the sheet and the one on the contact page are the same request, and the words stay when the page changes. */
let typed: Record<string, string> = {}
const fill = () => document.querySelectorAll<HTMLFormElement>('.ask form').forEach((form) => { for (const name in typed) { const f = form.elements.namedItem(name) as HTMLInputElement | null; if (f) f.value = typed[name] } })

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

    const show = (d: HTMLDialogElement) => {
      const root = document.documentElement
      root.style.setProperty('--room', `${innerWidth - root.clientWidth}px`)
      d.showModal()
    }
    const close = (d: HTMLDialogElement | null) => {
      if (!d?.open) return
      if (reduce) return d.close()
      d.dataset.closing = ''
      const inner = $('.panel', d)
      // Hand the panel back to the stylesheet, so the closing movement starts from where the finger left it.
      if (inner) inner.style.transform = ''
      const done = () => { delete d.dataset.closing; d.close() }
      ;($('.panel', d) ?? d).addEventListener('transitionend', done, { once: true })
      setTimeout(() => d.dataset.closing !== undefined && done(), 400)
    }

    /** Gives up after a while. Made by hand, because on phones that do not know AbortSignal.timeout the button would be dead. */
    const within = (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal }

    // The signed time a form carries. A weak line may lose it, so it is asked for until it comes, as long as the sheet is open. Never on sending: it would say that the form was opened only then.
    let again: ReturnType<typeof setTimeout> | undefined
    const stamp = async (form: HTMLFormElement) => {
      clearTimeout(again)
      const t = form.elements.namedItem('t') as HTMLInputElement
      if (t.value || !form.closest('dialog')?.open) return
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
      if (closer) return close(closer.closest('dialog'))
      if (t instanceof HTMLDialogElement && t.open) return close(t)
      // "Contact" on the contact page leads somebody who has been thanked there to a new form. By itself the page would stay as it is.
      const ask = t.closest('a[href="/contact"]') && $('main .ask')
      if (ask && $('form', ask)!.hidden) { thank(ask, false); ask.scrollIntoView() }
      if (t.closest('dialog.menu a[href]')) return (t.closest('dialog') as HTMLDialogElement).close()
      const zoom = t.closest<HTMLElement>('[data-zoom]')
      if (zoom) openViewer(zoom)
    }
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const z = t.closest?.<HTMLElement>('[data-zoom]')
      if (z && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openViewer(z) }
      // A link that is announced as a button answers to the space bar like one.
      const button = e.key === ' ' && t.closest?.<HTMLElement>('a[role="button"]')
      if (button) { e.preventDefault(); if (!e.repeat) button.click() }
    }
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
      const ask = $('.ask', e.target as HTMLElement)
      if (!ask) return
      thank(ask, false)
      $('[data-errors]', ask)!.textContent = ''
      ask.querySelectorAll('[aria-invalid]').forEach((f) => mark(f))
      fill()
    }

    // Viewer: pinch, double-tap or scroll to come nearer, always to the point that was touched; drag to move. The keyboard can do the same.
    const viewer = document.getElementById('viewer') as HTMLDialogElement | null
    function openViewer(el: HTMLElement) {
      if (!viewer) return
      const stage = $('.viewer-stage', viewer)!, img = $('.viewer-img', viewer)!
      const shown = $<HTMLImageElement>('img', el)
      img.style.cssText = `background:url("${shown?.currentSrc || el.dataset.zoom}") center/contain no-repeat;aspect-ratio:${shown ? `${shown.naturalWidth || 4}/${shown.naturalHeight || 5}` : '4/5'}`
      const full = new Image()
      full.onload = () => (img.style.backgroundImage = `url("${el.dataset.zoom}")`)
      full.src = el.dataset.zoom!
      $('.viewer-caption', viewer)!.textContent = el.dataset.caption ?? ''
      let s = 1, x = 0, y = 0, startDist = 0, startS = 1, lastTap = 0, sx = 0, sy = 0, ox = 0, oy = 0
      const pts = new Map<number, PointerEvent>()
      const apply = (animate: boolean) => {
        const maxX = (img.offsetWidth * (s - 1)) / 2, maxY = (img.offsetHeight * (s - 1)) / 2
        x = Math.max(-maxX, Math.min(maxX, x)); y = Math.max(-maxY, Math.min(maxY, y))
        img.style.transition = animate && !reduce ? 'transform 220ms cubic-bezier(0.23,1,0.32,1)' : 'none'
        img.style.transform = `translate(${x}px, ${y}px) scale(${s})`
        $('.viewer-zoom', viewer)!.textContent = Math.round(s * 100) + '%'
      }
      /** Changes the size and keeps what lies under the given point of the screen where it is. */
      const zoom = (to: number, at?: { clientX: number; clientY: number }, animate = false) => {
        const r = stage.getBoundingClientRect(), n = Math.max(1, Math.min(4, to))
        const px = at ? at.clientX - r.left - r.width / 2 : 0, py = at ? at.clientY - r.top - r.height / 2 : 0
        x = px - ((px - x) * n) / s; y = py - ((py - y) * n) / s; s = n
        apply(animate)
      }
      apply(false)
      stage.onpointerdown = (e) => {
        stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, e)
        if (pts.size === 2) { const [a, b] = [...pts.values()]; startDist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); startS = s }
        else { sx = e.clientX; sy = e.clientY; ox = x; oy = y; if (e.timeStamp - lastTap < 280) { zoom(s > 1 ? 1 : 2.5, e, true); ox = x; oy = y } lastTap = e.timeStamp }
      }
      stage.onpointermove = (e) => {
        if (!pts.has(e.pointerId)) return
        pts.set(e.pointerId, e)
        if (pts.size === 2) { const [a, b] = [...pts.values()]; zoom((startS * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) / startDist, { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }) }
        else if (s > 1) { x = ox + e.clientX - sx; y = oy + e.clientY - sy; apply(false) }
      }
      stage.onpointerup = stage.onpointercancel = (e) => { pts.delete(e.pointerId); if (s === 1) { x = y = 0; apply(true) } }
      stage.onwheel = (e) => { e.preventDefault(); zoom(s - e.deltaY * 0.004, e) }
      viewer.onkeydown = (e) => {
        const step = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key]
        if (step) { x += step[0]; y += step[1]; apply(true) } else if (e.key === '+' || e.key === '=') zoom(s * 1.5, undefined, true)
        else if (e.key === '-') zoom(s / 1.5, undefined, true)
        else if (e.key === '0') zoom(1, undefined, true)
        else return
        e.preventDefault()
      }
      show(viewer)
    }

    // Sheet: follows the finger exactly, and closes on distance or speed.
    const sheet = $<HTMLDialogElement>('dialog.sheet'), grip = sheet && $('.sheet-grip', sheet), panel = sheet && $('.panel', sheet)
    let startY = 0, lastY = 0, lastT = 0, v = 0, dragging = false
    const down = (e: PointerEvent) => { dragging = true; startY = lastY = e.clientY; lastT = e.timeStamp; v = 0; grip!.setPointerCapture(e.pointerId); sheet!.dataset.dragging = '' }
    const move = (e: PointerEvent) => { if (!dragging) return; const dy = e.clientY - startY; v = (e.clientY - lastY) / (e.timeStamp - lastT || 16); lastY = e.clientY; lastT = e.timeStamp; panel!.style.transform = `translateY(${dy < 0 ? dy * 0.2 : dy}px)` }
    const up = (e: PointerEvent) => { if (!dragging) return; dragging = false; delete sheet!.dataset.dragging; if (e.clientY - startY > panel!.offsetHeight * 0.35 || v > 0.6) close(sheet); else panel!.style.transform = '' }
    grip?.addEventListener('pointerdown', down); grip?.addEventListener('pointermove', move); grip?.addEventListener('pointerup', up); grip?.addEventListener('pointercancel', up)

    const onInput = (e: Event) => {
      const r = e.target as HTMLInputElement; const c = r.closest<HTMLElement>('.compare'); if (c) c.style.setProperty('--split', r.value + '%')
      if (!r.closest(FIELD)) return
      typed[r.name] = r.value
      mark(r)
      // The line above the form points to what is marked, so it goes with the last mark. What it says about the whole request stays.
      const above = $('.errors[data-marked]', r.form!)
      if (above && !$('[aria-invalid]', r.form!)) above.hidden = true
    }

    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        const doc = document.documentElement
        doc.style.setProperty('--page', (scrollY / Math.max(1, doc.scrollHeight - innerHeight)).toFixed(4))
        doc.toggleAttribute('data-scrolled', scrollY > 24)
        for (const el of document.querySelectorAll<HTMLElement>('[data-progress]')) {
          const r = el.getBoundingClientRect()
          const c = Math.max(0, Math.min(1, -r.top / Math.max(1, r.height - innerHeight)))
          el.style.setProperty('--p', c.toFixed(4))
          const n = Number(el.dataset.steps)
          if (n) {
            const step = String(Math.min(n - 1, Math.floor(c * n)))
            if (el.dataset.step !== step) {
              el.dataset.step = step
              el.querySelectorAll<HTMLElement>('[data-deck] > *').forEach((card, i) => { card.style.setProperty('--d', String(Math.max(0, i - +step))); card.toggleAttribute('data-gone', i < +step) })
              el.querySelectorAll('[data-step-out]').forEach((o) => (o.textContent = String(+step + 1).padStart(2, '0')))
            }
          }
        }
      })
    }
    const onTrack = (e: Event) => {
      const track = e.target as HTMLElement
      if (!track.classList?.contains('gallery-track')) return
      const count = track.parentElement?.querySelector('[data-count]')
      if (count) count.textContent = String(Math.round(track.scrollLeft / track.clientWidth) + 1)
    }

    document.addEventListener('click', onClick); document.addEventListener('keydown', onKey); document.addEventListener('cancel', onCancel, true); document.addEventListener('close', onClose, true)
    document.addEventListener('submit', onSubmit); document.addEventListener('input', onInput); document.addEventListener('scroll', onTrack, { capture: true, passive: true })
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll)
    return () => {
      document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); document.removeEventListener('cancel', onCancel, true); document.removeEventListener('close', onClose, true)
      document.removeEventListener('submit', onSubmit); document.removeEventListener('input', onInput); document.removeEventListener('scroll', onTrack, true)
      removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll)
    }
  }, [])

  // On every page: nothing of the page before stays open, the current menu entry is marked, the deck is dealt. Nothing fades in as you scroll.
  useEffect(() => {
    document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close())
    document.querySelectorAll<HTMLAnchorElement>('dialog.menu a[href]').forEach((a) => {
      const to = a.getAttribute('href')!
      const here = to === path ? 'page' : to !== '/' && path.startsWith(to + '/') ? 'true' : null
      if (here) a.setAttribute('aria-current', here); else a.removeAttribute('aria-current')
    })
    document.querySelectorAll<HTMLElement>('[data-deck] > *').forEach((c, i) => c.style.setProperty('--d', String(i)))
    // Words that were typed before this script was there, or that the browser has brought back, count as well.
    document.querySelectorAll<HTMLInputElement>(`main ${FIELD} > :is(input, textarea)`).forEach((f) => { if (f.value) typed[f.name] ??= f.value })
    fill()
    // A tap on Menu before this script was there has only changed the address. It is answered now.
    if (location.hash === '#site-menu') { history.replaceState(null, '', location.pathname + location.search); document.querySelector<HTMLElement>('header [data-open="menu"]')?.click() }
    dispatchEvent(new Event('scroll'))
  }, [path])

  return null
}
