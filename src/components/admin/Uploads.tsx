'use client'

import { useUploadHandlers } from '@payloadcms/ui'
import { type ReactNode, useEffect } from 'react'
import { sending } from '@/lib/fileKinds'

/** Stands around the whole admin, so it finds the ways of sending that the storage plugin has just set. Without storage there are none. */
export function Uploads({ children }: { children?: ReactNode }) {
  const { getUploadHandler, setUploadHandler } = useUploadHandlers()
  useEffect(() => {
    for (const [collectionSlug, library] of [['media', 'media'], ['documents', 'papers']] as const) {
      const send = getUploadHandler({ collectionSlug })
      if (send) setUploadHandler({ collectionSlug, handler: sending(library, send) })
    }
  }, [getUploadHandler, setUploadHandler])
  return children
}
export default Uploads
