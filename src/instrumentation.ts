import type { Instrumentation } from 'next'

/** Next calls this for every error on the server that a visitor would notice. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const [{ fromTheHouse, noteProblem }, { isNoFault }] = await Promise.all([import('./lib/problems'), import('./lib/failed')])
  // A page is asked for. Whatever is sent to one is a call of a function, also where Next only says that the page could not be drawn, as it does of a form of the old kind.
  const called = context.routeType === 'action' || (context.routeType === 'render' && request.method === 'POST')
  if (isNoFault(error, { routePath: context.routePath, routeType: called ? 'action' : context.routeType })) return
  // Only the admin has functions that a browser can call, and they are for people who are signed in. What a stranger writes into such a call breaks in a dozen ways, and does nothing.
  if (called && !(await fromTheHouse(request.headers))) return
  await noteProblem(error, { page: context.routePath, path: request.path })
}
