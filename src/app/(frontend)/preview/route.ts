import { cookies, draftMode } from 'next/headers'
import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { cms } from '@/lib/cms'
import { PREVIEW, previewMark } from '@/lib/preview'
import { siteOrigin } from '@/lib/site'

/** Opens a page as a draft. Only someone signed in to the admin can do this. */
export async function GET(request: NextRequest) {
  const payload = await cms()
  const { user } = await payload.auth({ headers: request.headers })
  const path = request.nextUrl.searchParams.get('path') ?? '/'
  if (!user) return new Response('Sign in to the admin to preview drafts.', { status: 401 })
  if (!/^\/(?!\/)[a-z0-9/_-]*$/i.test(path)) return new Response('Not a page address.', { status: 400 })
  const [draft, jar] = await Promise.all([draftMode(), cookies()])
  if (request.nextUrl.searchParams.get('exit')) { draft.disable(); jar.delete(PREVIEW) }
  else { draft.enable(); jar.set(PREVIEW, previewMark(), { httpOnly: true, sameSite: 'lax', secure: siteOrigin().startsWith('https:'), path: '/' }) }
  redirect(path)
}
