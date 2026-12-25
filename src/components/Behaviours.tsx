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
      if (count) count.textContent = String(Math.round(track.scrollLeft / track.clientWidth) + 1)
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
  }, [path])

  return null
}
