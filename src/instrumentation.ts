import type { Instrumentation } from 'next'

/** Next calls this for every error on the server that a visitor would notice. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const [{ noteProblem }, { isNoFault }] = await Promise.all([import('./lib/problems'), import('./lib/failed')])
  if (!isNoFault(error, context, request.headers.cookie)) await noteProblem(error, { page: context.routePath, path: request.path })
}
