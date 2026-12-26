'use client'

import { useNav } from '@payloadcms/ui'
import { useLayoutEffect } from 'react'

/**
 * Up to 1440 px the menu is shut when a page of the admin comes up. Payload (3.94.2) shuts it a moment after it has opened it
 * itself. Whoever moves the mouse or presses in that moment has the menu over the page, on a slow computer for up to a second,
 * and the press goes into the menu. So it is shut before it is ever shown. Stands above every page of the admin, and shows nothing.
 */
export function MenuShut() {
  const { hydrated, setNavOpen } = useNav()
  useLayoutEffect(() => {
    if (!hydrated && window.matchMedia('(max-width: 1440px)').matches) setNavOpen(false)
  }, [hydrated, setNavOpen])
  return null
}
export default MenuShut
