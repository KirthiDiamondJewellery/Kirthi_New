'use client'

import { toast } from '@payloadcms/ui'
import { type ReactNode, useEffect } from 'react'

/**
 * What went well is read at a glance, and on a telephone its message lies over the buttons at the foot of the screen. So it goes
 * after five seconds. The longer time, which is set for all, is for those that say why something was refused and what to do about it.
 */
export function Messages({ children }: { children?: ReactNode }) {
  useEffect(() => {
    const { success } = toast
    toast.success = (words, more) => success(words, { duration: 5_000, ...more })
    return () => { toast.success = success }
  }, [])
  return children
}
export default Messages
