'use client'

import { useField } from '@payloadcms/ui'

/** Above the box for captions: takes the text out of a file. What is wrong with it is said when the film is saved. */
export function CaptionsFile() {
  const { disabled, setValue } = useField<string>({ path: 'captions' })
  if (disabled) return null
  return (
    <p className="kd-file">
      <label htmlFor="captions-file">A file with captions</label>
      <input id="captions-file" type="file" accept=".vtt,.srt" onChange={async ({ target }) => { const file = target.files?.[0]; if (file) setValue(await file.text()) }}
        // The same file can be chosen again, once it has been put right.
        onClick={({ currentTarget }) => { currentTarget.value = '' }} />
    </p>
  )
}
export default CaptionsFile
