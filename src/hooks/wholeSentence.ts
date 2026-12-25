import type { AfterErrorHook } from 'payload'

type Told = { errors?: { message?: string; data?: { errors?: unknown } | null }[] } | undefined

/**
 * What the site has to say about a save reaches the screen as it was written. The admin takes a message for a list of boxes:
 * it cuts it at the first colon and at every comma after that. “Take it down on its own page: the change is kept there” and
 * every hour of the day would arrive in pieces. A sentence named as the message of the whole answer is shown as it is.
 * Where single boxes are at fault the admin marks them, and that stays.
 */
export const wholeSentence: AfterErrorHook = ({ result }) => {
  const [only, more] = (result as Told)?.errors ?? []
  if (!only?.message || more || only.data?.errors) return
  return { response: { ...result, message: only.message } }
}
