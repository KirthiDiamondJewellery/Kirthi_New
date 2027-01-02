'use client'

import { useFormFields } from '@payloadcms/ui'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { type MediaLike, originalProblems, provenanceProblems, soundProblems } from '@/lib/mediaRules'

const ASKED = ['alt', 'provenance', 'source', 'takenOn', 'sourceOriginal', 'aiTool', 'aiNote', 'approved', 'approvedBy', 'approvedOn', 'mimeType', 'poster', 'filmLink', 'captions', 'silent', 'nobodySpeaks', 'captionsThere', 'rightsExpire', 'withheld', 'readyToPublish'] as const

/** Beside the box "Ready to appear on the site": what is still in the way, as the form is filled in. */
export function WhyNot() {
  // What a file is, is noted down when it is saved. Until then the file that was just chosen says it: a film needs its poster frame.
  const { chosen, before, ...m } = JSON.parse(useFormFields(([f]) => JSON.stringify({ ...Object.fromEntries(ASKED.map((k) => [k, f[k]?.value ?? null])), before: Object.fromEntries(ASKED.map((k) => [k, f[k]?.initialValue ?? null])), chosen: (f.file?.value as File | undefined)?.type || null }))) as MediaLike & { chosen: string | null; before: MediaLike }
  const known = m.mimeType
  m.mimeType = chosen ?? known
  const from = m.provenance === 'ai-extended' && m.sourceOriginal ? String(m.sourceOriginal) : null
  const [original, setOriginal] = useState<MediaLike | null>(null)
  useEffect(() => { if (from) fetch(`/api/media/${from}?depth=0`).then((r) => (r.ok ? r.json() : null)).then(setOriginal).catch(() => {}) }, [from])
  // Whether a film has sound is known once it has arrived. One that was ready before anybody asked for its words stays on the site.
  const words = chosen ? [] : soundProblems(m), stays = words.length > 0 && before.readyToPublish === true && soundProblems(before).length > 0
  const own = [...provenanceProblems(m), ...(stays ? [] : words)], its = original && String(original.id) === from ? originalProblems(original) : []
  if (!own.length && !its.length && stays) return <div className="kd-why" role="status"><p>It stays on the site. One thing is still missing: {words.join(' ')}</p></div>
  if (!own.length && !its.length) return m.readyToPublish ? null : <div className="kd-why"><p>Nothing is missing. Save it, and it can appear on the site.</p></div>
  return (
    <div className="kd-why" role="status">
      <p>Not ready, because:</p>
      <ul>{own.map((p) => <li key={p}>{p}</li>)}
        {its.length ? <li>The original it was made from, <Link href={`/admin/collections/media/${from}`}>{original!.filename}</Link>, may not be shown. {its.join(' ')}</li> : null}</ul>
      {m.mimeType?.startsWith('video/') && !known ? <p>Save the film first. The box for its poster frame comes with that.</p> : null}
    </div>
  )
}
export default WhyNot
