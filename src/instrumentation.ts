import type { Instrumentation } from 'next'

/** Next calls this for every error on the server that a visitor would notice. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const [{ fromTheHouse, noteProblem }, { isNoFault }] = await Promise.all([import('./lib/problems'), import('./lib/failed')])
  if (isNoFault(error, context)) return
  // Only the admin has functions that a browser can call, and they are for people who are signed in. What a stranger writes into such a call breaks in a dozen ways, and does nothing.
  if (context.routeType === 'action' && !(await fromTheHouse(request.headers))) return
  await noteProblem(error, { page: context.routePath, path: request.path })
}
