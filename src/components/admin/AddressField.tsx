'use client'

import { Button, FieldLabel, TextInput, useField, useFormFields } from '@payloadcms/ui'
import { useRef, useState } from 'react'

/**
 * The address of a page. It follows the title until the first publish, so it is closed until someone asks to
 * write their own; after that it changes only on purpose, and the old address leads to the new one.
 */
export function AddressField({ path = 'slug', root }: { path?: string; root?: boolean }) {
  const { value, setValue, showError } = useField<string>({ path })
  const published = useFormFields(([f]) => Boolean(f.publishedSlug?.value))
  const [open, setOpen] = useState(false)
  const before = useRef('')
  const toggle = () => {
    if (open) setValue(before.current)
    else before.current = value ?? ''
    setOpen(!open)
  }
  const note = !open
    ? published ? 'This has been published, so its address stays as it is.' : 'Follows the title until you publish.'
    : published ? 'When you publish, the old address will lead to the new one.' : `Small letters, numbers and hyphens${root ? ', for example heritage or pages/care' : ''}.`
  return (
    <div className="field-type text kd-address">
      <FieldLabel htmlFor={`field-${path}`} label="Address" path={path} />
      <TextInput path={path} value={value ?? ''} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setValue(e.target.value)} readOnly={!open} showError={showError} />
      <p>{note}</p>
      <Button buttonStyle="none" onClick={toggle}>{open ? 'Leave it as it was' : published ? 'Change the address' : 'Write my own'}</Button>
    </div>
  )
}
export default AddressField
