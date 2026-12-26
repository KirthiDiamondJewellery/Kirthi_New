import type { Deps } from './contract'

/** Razorpay's list of payments beside ours (12.3). Not built yet (builder B): nothing is compared, and it says so. */
export const books = async (_deps: Deps, _days: number): Promise<{ seen: number; odd: string[] }> => ({ seen: 0, odd: ['Nothing was compared: this is not built yet.'] })
