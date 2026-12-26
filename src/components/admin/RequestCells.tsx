'use client'

import { DefaultCell } from '@payloadcms/ui'
import type { DefaultCellComponentProps } from 'payload'

/** The list of requests shows the right name and number where staff have noted one, and in the place of “New” that a request is not used any more. */
export const Name = (p: DefaultCellComponentProps) => <DefaultCell {...p} cellData={p.rowData?.rightName || p.cellData} />
export const Phone = (p: DefaultCellComponentProps) => <DefaultCell {...p} cellData={p.rowData?.rightPhone || p.cellData} />
export const Status = (p: DefaultCellComponentProps) => (p.rowData?.doNotUse ? <span>Not used any more</span> : <DefaultCell {...p} />)
