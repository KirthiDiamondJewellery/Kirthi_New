'use client'
import type { FormState } from '@/lib/orders/contract'

/** The form of a piece (13.4, 13.5). It imports nothing of src/lib/orders but types and words.ts. Not built yet (builder C). */
export const BuyForm = (_: { action: (before: FormState, form: FormData) => Promise<FormState>; first: FormState }) => null
