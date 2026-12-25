import { draftMode } from 'next/headers'
import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { cms } from '@/lib/cms'

/** Opens a page as a draft. Only someone signed in to the admin can do this. */
export async function GET(request: NextRequest) {
  const payload = await cms()
  const { user } = await payload.auth({ headers: request.headers })
  const path = request.nextUrl.searchParams.get('path') ?? '/'
  if (!user) return new Response('Sign in to the admin to preview drafts.', { status: 401 })
  if (!/^\/(?!\/)[a-z0-9/_-]*$/i.test(path)) return new Response('Not a page address.', { status: 400 })
  const draft = await draftMode()
  if (request.nextUrl.searchParams.get('exit')) draft.disable()
  else draft.enable()
  redirect(path)
}
