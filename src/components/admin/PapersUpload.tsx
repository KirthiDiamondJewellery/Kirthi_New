'use client'

import { useConfig, useUploadHandlers } from '@payloadcms/ui'
import { upload } from '@vercel/blob/client'
import { type ReactNode, useEffect } from 'react'
import type { Send } from '@/lib/fileKinds'

/**
 * How the browser sends a paper to the store ahead of its form, step by step as the storage plugin's own way, which knows open
 * stores alone. The site hands out a permission for this one file, never the key. It also hears what kind of paper it is,
 * because as long as there is no lock a signed one must not even set out.
 */
export const sendPaper = (route: string, access: 'public' | 'private'): Send => async ({ file, kind, updateFilename }) => {
  const asked = await fetch(`${route}?issue-client-upload=1`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ collectionSlug: 'documents', filename: file.name, mimeType: file.type, kind }) })
  if (!asked.ok) throw new Error('The site does not take this paper.')
  const { clientUploadContext: { signedReceipt }, filename, pathname } = (await asked.json()) as { clientUploadContext: { signedReceipt: string }; filename: string; pathname: string }
  updateFilename(filename)
  await upload(pathname, file, { access, contentType: file.type, handleUploadUrl: route, clientPayload: JSON.stringify({ collectionSlug: 'documents', mimeType: file.type, signedReceipt }) })
  return { signedReceipt }
}

type Props = { children?: ReactNode; locked?: boolean; serverHandlerPath: string }
export function PapersUpload({ children, locked, serverHandlerPath }: Props) {
  const { setUploadHandler } = useUploadHandlers(), { config: { routes: { api } } } = useConfig()
  useEffect(() => { setUploadHandler({ collectionSlug: 'documents', handler: sendPaper(`${api}${serverHandlerPath}`, locked ? 'private' : 'public') }) }, [api, locked, serverHandlerPath, setUploadHandler])
  return children
}
export default PapersUpload
