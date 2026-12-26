'use client'

import { toast, useUploadHandlers } from '@payloadcms/ui'
import { type ReactNode, useEffect } from 'react'
import { answered, sending } from '@/lib/fileKinds'

const waits = (yes: boolean) => {
  if (yes) toast.warning('There is no connection at the moment. The file is sent as soon as there is one again. Please keep this window open.', { id: 'no-connection', duration: Infinity })
  else toast.dismiss('no-connection')
}

/** Stands around the whole admin, so it finds the ways of sending that the storage plugin has just set. Without storage there are none. */
export function Uploads({ children }: { children?: ReactNode }) {
  const { getUploadHandler, setUploadHandler } = useUploadHandlers()
  useEffect(() => {
    for (const [collectionSlug, library] of [['media', 'media'], ['documents', 'papers']] as const) {
      const send = getUploadHandler({ collectionSlug })
      if (send) setUploadHandler({ collectionSlug, handler: sending(library, send, undefined, waits) })
    }
  }, [getUploadHandler, setUploadHandler])
  useEffect(() => {
    const ask = window.fetch
    window.fetch = answered(ask)
    return () => { window.fetch = ask }
  }, [])
  return children
}
export default Uploads
