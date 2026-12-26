import type { Instrumentation } from 'next'

/** Next calls this for every error on the server that a visitor would notice. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const [{ noteProblem }, { unreadable }] = await Promise.all([import('./lib/problems'), import('./lib/failed')])
  // Payload reads some requests before it minds its own errors.
  if (context.routePath.includes('/api/') && unreadable(error)) return
  await noteProblem(error, { page: context.routePath, path: request.path })
}
