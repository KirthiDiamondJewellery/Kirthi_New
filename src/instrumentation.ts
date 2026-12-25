import type { Instrumentation } from 'next'

/** Next calls this for every error on the server that a visitor would notice. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { noteProblem } = await import('./lib/problems')
  await noteProblem(error, { page: context.routePath, path: request.path })
}
