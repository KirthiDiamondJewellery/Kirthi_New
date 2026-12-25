'use client'

import { Button, FieldLabel, TextInput, useDocumentInfo, useField, useFormFields } from '@payloadcms/ui'
import { useRef, useState } from 'react'
import { isFrame } from '@/lib/slug'

/**
 * The address of a page. It follows the title until the first publish, so it is closed until someone asks to
 * write their own; after that it changes only on purpose, and the old address leads to the new one.
 */
export function AddressField({ path = 'slug', root, readOnly }: { path?: string; root?: boolean; readOnly?: boolean }) {
  const { value, setValue, showError } = useField<string>({ path })
  const { collectionSlug } = useDocumentInfo()
  const published = useFormFields(([f]) => Boolean(f.publishedSlug?.value))
  const [open, setOpen] = useState(false)
  const before = useRef('')
  const toggle = () => {
    if (open) setValue(before.current)
    else before.current = value ?? ''
    setOpen(!open)
  }
  // The Boutique, The Journal and Contact are made by the site; an entry with their address holds their words.
  const note = collectionSlug === 'pages' && isFrame(value) ? `This entry holds the words and sections of the page /${value}. Until it is published, that page shows its standard words.` : !open
    ? published ? 'This has been published, so its address stays as it is.' : 'Follows the title until you publish.'
    : published ? 'When you publish, the old address will lead to the new one.' : `Small letters, numbers and hyphens${root ? ', for example heritage or pages/care' : ''}.`
  return (
    <div className="field-type text kd-address">
      <FieldLabel htmlFor={`field-${path}`} label="Address" path={path} />
      <TextInput path={path} value={value ?? ''} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setValue(e.target.value)} readOnly={!open} showError={showError} />
      <p>{note}</p>
      {readOnly ? null : <Button buttonStyle="none" onClick={toggle}>{open ? 'Leave it as it was' : published ? 'Change the address' : 'Write my own'}</Button>}
    </div>
  )
}
export default AddressField
