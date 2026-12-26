'use client'

import { useModal } from '@payloadcms/ui'
import { useEffect } from 'react'

/**
 * A panel that opens beside a page is shut with its cross, with Esc, or by a press beside it. The cross asks first when something
 * typed there is not saved. For the other two Payload asks nobody (3.94.2), and what somebody had written about an author, or
 * about a dozen photographs sent at once, was gone. So both press the cross. Stands above every page of the admin, and shows nothing.
 */
export function PanelShut() {
  const { modalState } = useModal()
  // Only what was opened last: where a question stands over the panel, Esc goes back to the panel.
  const last = Object.values(modalState).filter((m) => m.isOpen).sort((a, b) => (b.openedOn ?? 0) - (a.openedOn ?? 0))[0]?.slug
  useEffect(() => {
    if (!last) return
    const onShut = (e: MouseEvent | KeyboardEvent) => {
      if ('key' in e ? e.key !== 'Escape' || e.isComposing : (e.target as Element).id !== `close-drawer__${last}`) return
      const cross = document.getElementById(last)?.querySelector<HTMLElement>('.doc-drawer__header-close, .drawer-close-button')
      if (!cross) return
      e.preventDefault()
      e.stopPropagation()
      cross.click()
    }
    window.addEventListener('click', onShut, true)
    window.addEventListener('keydown', onShut, true)
    return () => { window.removeEventListener('click', onShut, true); window.removeEventListener('keydown', onShut, true) }
  }, [last])
  return null
}
export default PanelShut
