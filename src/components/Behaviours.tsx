'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

/**
 * The site's interactions, kept small and free of libraries: the menu and the enquiry sheet, the swipe
 * gallery and its zoom viewer, the compare slider, the scroll thread, and reveal on entry.
 * Everything here improves a page that already works without it.
 */
export function Behaviours() {
  const path = usePathname()

  // Once: listeners that live on the document.
  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)

    const close = (d: HTMLDialogElement | null) => {
      if (!d?.open) return
      if (reduce) return d.close()
      d.dataset.closing = ''
      const done = () => { delete d.dataset.closing; d.style.removeProperty('--drag'); d.close() }
      ;($('.panel', d) ?? d).addEventListener('transitionend', done, { once: true })
      setTimeout(() => d.dataset.closing !== undefined && done(), 400)
    }

    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement
      const opener = t.closest<HTMLElement>('[data-open]')
      if (opener) {
        const d = document.getElementById(opener.dataset.open!) as HTMLDialogElement | null
        if (!d?.showModal) return
        e.preventDefault()
        if (d.open) return
        const context = opener.dataset.context === 'piece' ? `Enquiry: ${$('[data-piece-name]')?.dataset.pieceName ?? 'a piece'}` : opener.dataset.context
        const form = $<HTMLFormElement>('form', d)
        if (form && d.classList.contains('sheet')) {
          delete d.dataset.sent
          ;(form.elements.namedItem('context') as HTMLInputElement).value = context ?? ''
          ;(form.elements.namedItem('page') as HTMLInputElement).value = location.pathname
          ;(form.elements.namedItem('piece') as HTMLInputElement).value = opener.dataset.context === 'piece' ? ($('[data-piece-id]')?.dataset.pieceId ?? '') : ''
          const out = $('[data-context-out]', d)
          if (out) out.textContent = context ?? ''
          fetch('/enquire/stamp').then((r) => r.text()).then((s) => ((form.elements.namedItem('t') as HTMLInputElement).value = s)).catch(() => {})
        }
        return d.showModal()
      }
      const closer = t.closest('[data-close]')
      if (closer) return close(closer.closest('dialog'))
      if (t instanceof HTMLDialogElement && t.open) return close(t)
      if (t.closest('dialog.menu a[href]')) return (t.closest('dialog') as HTMLDialogElement).close()
      const zoom = t.closest<HTMLElement>('[data-zoom]')
      if (zoom) openViewer(zoom)
    }
    const onKey = (e: KeyboardEvent) => {
      const z = (e.target as HTMLElement).closest?.<HTMLElement>('[data-zoom]')
      if (z && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openViewer(z) }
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
        const r = await fetch('/enquire', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) })
        const j = (await r.json()) as { ok: boolean; errors?: Record<string, string> }
        if (j.ok) { d.dataset.sent = ''; form.reset() } else errors.textContent = Object.values(j.errors ?? { form: 'Please check the form.' }).join(' ')
      } catch {
        errors.textContent = 'This could not be sent. Please check your connection, or call the boutique.'
      }
      button.disabled = false
    }

    // Viewer: pinch to zoom, drag to pan, double-tap or scroll to zoom.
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
      apply(false)
      stage.onpointerdown = (e) => {
        stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, e)
        if (pts.size === 2) { const [a, b] = [...pts.values()]; startDist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); startS = s }
        else { sx = e.clientX; sy = e.clientY; ox = x; oy = y; if (e.timeStamp - lastTap < 280) { s = s > 1 ? 1 : 2.5; if (s === 1) x = y = 0; apply(true) } lastTap = e.timeStamp }
      }
      stage.onpointermove = (e) => {
        if (!pts.has(e.pointerId)) return
        pts.set(e.pointerId, e)
        if (pts.size === 2) { const [a, b] = [...pts.values()]; s = Math.max(1, Math.min(4, (startS * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) / startDist)); apply(false) }
        else if (s > 1) { x = ox + e.clientX - sx; y = oy + e.clientY - sy; apply(false) }
      }
      stage.onpointerup = stage.onpointercancel = (e) => { pts.delete(e.pointerId); if (s === 1) { x = y = 0; apply(true) } }
      stage.onwheel = (e) => { e.preventDefault(); s = Math.max(1, Math.min(4, s - e.deltaY * 0.004)); apply(false) }
      viewer.showModal()
    }

    // Sheet: follows the finger exactly, and closes on distance or speed.
    const sheet = $<HTMLDialogElement>('dialog.sheet'), grip = sheet && $('.sheet-grip', sheet), panel = sheet && $('.panel', sheet)
    let startY = 0, lastY = 0, lastT = 0, v = 0, dragging = false
    const down = (e: PointerEvent) => { dragging = true; startY = lastY = e.clientY; lastT = e.timeStamp; v = 0; grip!.setPointerCapture(e.pointerId); sheet!.dataset.dragging = '' }
    const move = (e: PointerEvent) => { if (!dragging) return; const dy = e.clientY - startY; v = (e.clientY - lastY) / (e.timeStamp - lastT || 16); lastY = e.clientY; lastT = e.timeStamp; sheet!.style.setProperty('--drag', (dy < 0 ? dy * 0.2 : dy) + 'px') }
    const up = (e: PointerEvent) => { if (!dragging) return; dragging = false; delete sheet!.dataset.dragging; if (e.clientY - startY > panel!.offsetHeight * 0.35 || v > 0.6) close(sheet); else sheet!.style.setProperty('--drag', '0px') }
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
      if (count) count.textContent = String(Math.round(track.scrollLeft / track.clientWidth) + 1).padStart(2, '0')
    }

    document.addEventListener('click', onClick); document.addEventListener('keydown', onKey); document.addEventListener('cancel', onCancel, true)
    document.addEventListener('submit', onSubmit); document.addEventListener('input', onInput); document.addEventListener('scroll', onTrack, { capture: true, passive: true })
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll)
    return () => {
      document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); document.removeEventListener('cancel', onCancel, true)
      document.removeEventListener('submit', onSubmit); document.removeEventListener('input', onInput); document.removeEventListener('scroll', onTrack, true)
      removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll)
    }
  }, [])

  // On every page: mark the current menu entry, deal the deck, reveal what enters the screen.
  useEffect(() => {
    document.querySelectorAll<HTMLAnchorElement>('dialog.menu a[href]').forEach((a) => a.toggleAttribute('aria-current', a.getAttribute('href') === path || (a.getAttribute('href') !== '/' && path.startsWith(a.getAttribute('href') + '/'))))
    document.querySelectorAll<HTMLElement>('[data-deck] > *').forEach((c, i) => c.style.setProperty('--d', String(i)))
    dispatchEvent(new Event('scroll'))
    const targets = document.querySelectorAll('[data-reveal]:not(.in)')
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) { targets.forEach((el) => el.classList.add('in')); return }
    const io = new IntersectionObserver((entries) => { for (const en of entries) if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target) } }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
    targets.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [path])

  return null
}
