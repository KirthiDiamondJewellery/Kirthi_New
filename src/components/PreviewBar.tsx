'use client'

import { RefreshRouteOnSave } from '@payloadcms/live-preview-react'
import { usePathname, useRouter } from 'next/navigation'

/** Shown only while previewing drafts: says so, refreshes when the editor saves, and offers the way out. */
export function PreviewBar({ serverURL }: { serverURL: string }) {
  const router = useRouter()
  const path = usePathname()
  return (
    <div className="previewbar" role="status">
      <RefreshRouteOnSave refresh={() => router.refresh()} serverURL={serverURL} />
      <span>Preview. Drafts are shown.</span>
      <a href={`/preview?exit=1&path=${encodeURIComponent(path)}`}>Leave preview</a>
    </div>
  )
}
