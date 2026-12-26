import type { Deps } from './contract'

/** What the timer does for orders, every ten minutes (12.3). Not built yet (builder B): it does nothing and says so. */
export async function tidy(_deps: Deps): Promise<{ done: Record<string, number>; left: string[] }> {
  return { done: {}, left: ['Everything: this is not built yet.'] }
}
