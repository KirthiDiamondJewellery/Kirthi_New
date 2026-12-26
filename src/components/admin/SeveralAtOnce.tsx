'use client'

import { Button, useBulkUpload, useForm, useFormFields, useListDrawer, useModal } from '@payloadcms/ui'
import type { Row } from 'payload'
import { useEffect, useRef } from 'react'

/**
 * Beneath a list of photographs: fills it in one go. The admin itself takes one line for each picture, and three presses
 * for each line, which nobody does thirty times for a wedding. They are ticked in the library, or come from the telephone,
 * and each gets a line of its own at the end of the list, in the order in which they were ticked or chosen. The lines come
 * folded, with the picture in them: open, eight of them fill four screens of a telephone, and none could be dragged past another.
 */
export function SeveralAtOnce({ path, schemaPath, readOnly }: { path: string; schemaPath?: string; readOnly?: boolean }) {
  const { addFieldRow, dispatchFields, getField } = useForm(), rows = useFormFields(([fields]) => fields[path]?.rows), before = useRef<Row[] | null>(null)
  const [Library, , { closeDrawer, openDrawer }] = useListDrawer({ collectionSlugs: ['media'] })
  const { drawerSlug, setCollectionSlug, setOnSuccess } = useBulkUpload(), { openModal } = useModal()
  useEffect(() => {
    const had = before.current
    if (!had || !rows) return
    before.current = null
    dispatchFields({ type: 'SET_ALL_ROWS_COLLAPSED', path, updatedRows: rows.map((r) => (had.some((h) => h.id === r.id) ? r : { ...r, collapsed: true })) })
  }, [dispatchFields, path, rows])
  if (readOnly) return null
  const add = (ids: (number | string)[]) => {
    const there = (before.current = getField(path)?.rows ?? []).length
    ids.forEach((id, n) => addFieldRow({ path, schemaPath: schemaPath ?? path, rowIndex: there + n, subFieldState: { item: { initialValue: id, valid: true, value: id } } }))
  }
  return (
    <div className="kd-several">
      <Button buttonStyle="icon-label" icon="plus" iconPosition="left" iconStyle="with-border" onClick={openDrawer}>Choose several from the library</Button>
      <Button buttonStyle="icon-label" icon="plus" iconPosition="left" iconStyle="with-border" onClick={() => { setCollectionSlug('media'); setOnSuccess((saved) => add(saved.map((s) => s.doc.id))); openModal(drawerSlug) }}>Upload several</Button>
      <Library enableRowSelections onBulkSelect={(ticked) => { add([...ticked].filter(([, yes]) => yes).map(([id]) => id)); closeDrawer() }} onSelect={({ doc }) => { add([doc.id]); closeDrawer() }} />
    </div>
  )
}
export default SeveralAtOnce
