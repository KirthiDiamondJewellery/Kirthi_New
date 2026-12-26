'use client'

import { useLayoutEffect } from 'react'

/**
 * A list writes into its own address how it is sorted (Payload 3.94.2). Where it was the first page to load, by a typed address
 * or on a phone that had thrown the page away meanwhile, it does so before Next keeps watch, and wipes out what Next needs to
 * come back to it. Whoever then opened an entry and went back had the address of the list, and still the entry on the screen.
 * So what stands there is kept until Next keeps watch itself. Stands above every page of the admin, and shows nothing.
 */
export function WayBack() {
  useLayoutEffect(() => {
    const { history } = window, write = history.replaceState
    if (!Object.hasOwn(history, 'replaceState')) history.replaceState = (state, unused, url) => write.call(history, state ?? history.state, unused, url)
  }, [])
  return null
}
export default WayBack
