'use client'
import type { FormState } from '@/lib/orders/contract'

/** The form for complaints (13.8). It works as BuyForm does. Not built yet (builder C). */
export const ComplaintForm = (_: { action: (before: FormState, form: FormData) => Promise<FormState>; first: FormState }) => null
