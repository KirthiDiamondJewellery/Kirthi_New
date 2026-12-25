'use client'

import { RefreshRouteOnSave } from '@payloadcms/live-preview-react'
import { usePathname, useRouter } from 'next/navigation'
import { useRef } from 'react'

/** Shown only while previewing drafts: says so, refreshes when the editor saves, and offers the way out. */
export function PreviewBar() {
  const router = useRouter()
  const path = usePathname()
  const loaded = useRef(false)
  // It also asks for a refresh when it appears. The page is new then, and one that is not found would be loaded again without end.
  const refresh = () => { if (loaded.current) router.refresh(); loaded.current = true }
  return (
    <div className="previewbar" role="status">
      <RefreshRouteOnSave refresh={refresh} serverURL={typeof window === 'undefined' ? '' : window.location.origin} />
      <span>Preview. Drafts are shown.</span>
      <a href={`/preview?exit=1&path=${encodeURIComponent(path)}`}>Leave preview</a>
    </div>
  )
}
