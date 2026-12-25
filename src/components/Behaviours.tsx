'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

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

    // The signed time a form carries. Asked for when the sheet opens, and once more on sending if it never came.
    const stamp = (form: HTMLFormElement) => fetch('/enquire/stamp', { signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? r.text() : '')).then((s) => { if (s) (form.elements.namedItem('t') as HTMLInputElement).value = s }).catch(() => {})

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
        const context = opener.dataset.context === 'piece' ? `Enquiry: ${$('[data-piece-name]')?.dataset.pieceName ?? 'a piece'}` : opener.dataset.context
        const form = $<HTMLFormElement>('form', d)
        if (form && d.classList.contains('sheet')) {
          delete d.dataset.sent
          ;(form.elements.namedItem('context') as HTMLInputElement).value = context ?? ''
          ;(form.elements.namedItem('page') as HTMLInputElement).value = location.pathname
          ;(form.elements.namedItem('piece') as HTMLInputElement).value = opener.dataset.context === 'piece' ? ($('[data-piece-id]')?.dataset.pieceId ?? '') : ''
          const out = $('[data-context-out]', d)
          if (out) out.textContent = context ?? ''
          const ask = opener.dataset.context === 'piece' ? $('[data-ask]')?.dataset.ask : ''
          d.querySelectorAll<HTMLAnchorElement>('a[data-chat]').forEach((a) => { a.search = ask ? `?text=${encodeURIComponent(ask)}` : '' })
          void stamp(form)
        }
        return show(d)
      }
      const closer = t.closest('[data-close]')
      if (closer) return close(closer.closest('dialog'))
      if (t instanceof HTMLDialogElement && t.open) return close(t)
      if (t.closest('dialog.menu a[href]')) return (t.closest('dialog') as HTMLDialogElement).close()
      const turn = t.closest<HTMLElement>('.gallery [data-turn]')
      if (turn) {
        const track = $('.gallery-track', turn.closest('.gallery')!)!, n = track.childElementCount
        return track.scrollTo({ left: ((Math.round(track.scrollLeft / track.clientWidth) + Number(turn.dataset.turn) + n) % n) * track.clientWidth, behavior: reduce ? 'instant' : 'smooth' })
      }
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

    // The enquiry sheet sends without leaving the page, and says plainly what happened.
    const onSubmit = async (e: SubmitEvent) => {
      const form = (e.target as HTMLElement).closest<HTMLFormElement>('dialog.sheet form')
      if (!form) return
      e.preventDefault()
      const d = form.closest('dialog') as HTMLDialogElement
      const button = $<HTMLButtonElement>('button[type="submit"]', form)!
      const errors = $('[data-errors]', d)!
      button.disabled = true
      errors.textContent = ''
      try {
        if (!(form.elements.namedItem('t') as HTMLInputElement).value) await stamp(form)
        const r = await fetch('/enquire', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) })
        const j = (await r.json()) as { ok: boolean; errors?: Record<string, string> }
        if (j.ok) { d.dataset.sent = ''; form.reset(); $('.sent', d)?.focus() } else errors.textContent = Object.values(j.errors ?? { form: 'Please check the form.' }).join(' ')
        const wrong = [...form.elements].filter((f) => { const bad = Boolean(j.errors?.[(f as HTMLInputElement).name]); f.toggleAttribute('aria-invalid', bad); if (bad) f.setAttribute('aria-invalid', 'true'); return bad })
        ;(wrong[0] as HTMLElement | undefined)?.focus()
      } catch {
        errors.textContent = 'This could not be sent. Please check your connection, or call the boutique.'
      }
      button.disabled = false
    }

    // Viewer: pinch, double-tap or scroll to come nearer, always to the point that was touched; drag to move. The keyboard can do the same.
    // It goes through the pictures of a gallery, or else of the whole page, and leaves the page at the one seen last.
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
        if (by) el.scrollIntoView({ block: 'nearest', inline: 'center' })
        ratio = small?.naturalWidth ? small.naturalWidth / small.naturalHeight : 0.8
        img.style.backgroundImage = `url("${small?.currentSrc || el.dataset.zoom}")`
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
        if (e.timeStamp - lastTap < 280) zoom(s > 1 ? 1 : 2.5, e, true)
        lastTap = e.timeStamp
      }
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
    const sheet = $<HTMLDialogElement>('dialog.sheet'), grip = sheet && $('.sheet-grip', sheet), panel = sheet && $('.panel', sheet)
    let startY = 0, lastY = 0, lastT = 0, v = 0, dragging = false
    const down = (e: PointerEvent) => { if (matchMedia('(min-width: 900px)').matches) return; dragging = true; startY = lastY = e.clientY; lastT = e.timeStamp; v = 0; grip!.setPointerCapture(e.pointerId); sheet!.dataset.dragging = '' }
    const move = (e: PointerEvent) => { if (!dragging) return; const dy = e.clientY - startY; v = (e.clientY - lastY) / (e.timeStamp - lastT || 16); lastY = e.clientY; lastT = e.timeStamp; panel!.style.transform = `translateY(${dy < 0 ? dy * 0.2 : dy}px)` }
    const up = (e: PointerEvent) => { if (!dragging) return; dragging = false; delete sheet!.dataset.dragging; if (e.clientY - startY > panel!.offsetHeight * 0.35 || v > 0.6) close(sheet); else panel!.style.transform = '' }
    grip?.addEventListener('pointerdown', down); grip?.addEventListener('pointermove', move); grip?.addEventListener('pointerup', up); grip?.addEventListener('pointercancel', up)

    const onInput = (e: Event) => { const r = e.target as HTMLInputElement; const c = r.closest<HTMLElement>('.compare'); if (c) c.style.setProperty('--split', r.value + '%') }

    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        const doc = document.documentElement
        doc.style.setProperty('--page', (scrollY / Math.max(1, doc.scrollHeight - innerHeight)).toFixed(4))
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
    // The browser lets an entry that is half in sight stay so when the Tab key reaches it.
    const onFocus = (e: FocusEvent) => { const t = e.target as HTMLElement; if (t.matches('.strip > :focus-visible')) t.scrollIntoView({ block: 'nearest', inline: 'start' }) }

    document.addEventListener('click', onClick); document.addEventListener('keydown', onKey); document.addEventListener('cancel', onCancel, true)
    document.addEventListener('submit', onSubmit); document.addEventListener('input', onInput); document.addEventListener('scroll', onTrack, { capture: true, passive: true }); document.addEventListener('focusin', onFocus)
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll)
    return () => {
      document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); document.removeEventListener('cancel', onCancel, true)
      document.removeEventListener('submit', onSubmit); document.removeEventListener('input', onInput); document.removeEventListener('scroll', onTrack, true); document.removeEventListener('focusin', onFocus)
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
    dispatchEvent(new Event('scroll'))
    // The main buttons of the page itself, between the bar and the dock. While one is in sight, the dock steps back (styles.css).
    const seen = new Set<Element>()
    const own = (is: boolean) => document.documentElement.toggleAttribute('data-own-button', is)
    const watch = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); own(seen.size > 0) }, { rootMargin: '-60px 0px -72px' })
    document.querySelectorAll('main .btn.primary[data-open="enquire"]').forEach((b) => watch.observe(b))
    return () => { watch.disconnect(); own(false) }
  }, [path])

  return null
}
