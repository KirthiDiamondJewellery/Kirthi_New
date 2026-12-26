import type { Instrumentation } from 'next'

/** Next calls this for every error on the server that a visitor would notice. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const [{ noteProblem }, { isNoFault }] = await Promise.all([import('./lib/problems'), import('./lib/failed')])
  // The owner shows the list to whoever looks after the site, and what stands behind /reset/ is the key to somebody's account.
  if (!isNoFault(error, context, request.headers.cookie)) await noteProblem(error, { page: context.routePath, path: request.path.replace(/(\/reset\/).+/, '$1…') })
}
