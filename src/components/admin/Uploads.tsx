'use client'

import { toast, useUploadHandlers } from '@payloadcms/ui'
import { type ReactNode, useEffect } from 'react'
import { answered, sending, TAKES } from '@/lib/fileKinds'

const waits = (yes: boolean) => {
  if (yes) toast.warning('There is no connection at the moment. The file is sent as soon as there is one again. Please keep this window open.', { id: 'no-connection', duration: Infinity })
  else toast.dismiss('no-connection')
}

/** The window for several files takes those that it can use and says nothing about the rest. An iPhone's own HEIC photographs were simply not there, and nobody was told. */
const leftOut = (e: Event) => {
  const takes = (e.target as Element).closest?.('.bulk-upload--add-files')?.querySelector('input')?.accept.split(/,\s*/)
  const { files } = (e as DragEvent).dataTransfer ?? (e as ClipboardEvent).clipboardData ?? (e.target as HTMLInputElement), others = takes ? [...(files ?? [])].filter((f) => !takes.includes(f.type)) : []
  if (others.length) toast.error(`Left out, because this kind of file is not used here: ${others.map((f) => `“${f.name}”`).join(', ')}. ${TAKES[takes!.includes('application/pdf') ? 'papers' : 'media']}`)
}

/** What is written for several files is nowhere else until they are saved. Somebody who loads the page anew, which a telephone does when it is pulled down, is asked first. */
const unsaved = (e: BeforeUnloadEvent) => { if (document.querySelector('.file-selections__fileRow')) e.preventDefault() }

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
  useEffect(() => {
    for (const way of ['change', 'drop', 'paste']) window.addEventListener(way, leftOut, true)
    window.addEventListener('beforeunload', unsaved)
    return () => { for (const way of ['change', 'drop', 'paste']) window.removeEventListener(way, leftOut, true); window.removeEventListener('beforeunload', unsaved) }
  }, [])
  return children
}
export default Uploads
