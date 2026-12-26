'use client'

import { useFormFields } from '@payloadcms/ui'
import { useEffect } from 'react'
import { kindsChosen } from '@/lib/fileKinds'

/**
 * Stands beneath the kind of a paper. The admin sends a file ahead of its form, so what is chosen here is noted beside the
 * file. `refused` is why the house takes no signed paper yet. It is said as soon as somebody calls one that, not first when
 * they have filled in the rest and press “Save”.
 */
export function PaperKind({ refused }: { refused?: string | null }) {
  const kind = useFormFields(([f]) => f.kind?.value), before = useFormFields(([f]) => f.kind?.initialValue), file = useFormFields(([f]) => f.file?.value)
  useEffect(() => { if (file instanceof File) kindsChosen.set(file, kind) }, [file, kind])
  return refused && kind === 'Consent' && (before !== 'Consent' || file instanceof File) ? <div className="kd-why" role="alert"><p>{refused}</p></div> : null
}
export default PaperKind
