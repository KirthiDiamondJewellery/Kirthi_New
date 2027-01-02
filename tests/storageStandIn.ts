import { createHmac } from 'crypto'
import { createServer, type IncomingMessage } from 'http'
import type { AddressInfo } from 'net'

type Kept = { data: Buffer; type: string; at: string }
type Permission = { pathname?: string; maximumSizeInBytes?: number; allowedContentTypes?: string[]; validUntil?: number; allowOverwrite?: boolean }

const whole = async (req: IncomingMessage) => { const parts: Buffer[] = []; for await (const p of req) parts.push(p as Buffer); return Buffer.concat(parts) }

const partsOf = (token: string) => Buffer.from(token.split('_')[4], 'base64').toString().split('.')
/** What a browser was allowed to send, as the storage reads it from the permission. */
export const permissionIn = (token: string): Permission => JSON.parse(Buffer.from(partsOf(token)[1], 'base64').toString())
/** The name of a store stands in its key, and in every permission that was made with it. */
const storeIn = (token: string) => token.split('_')[3]

/** The two stores of the house: an open one for what the site shows, and a locked one for papers. */
const KEYS = { BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_teststore_secret', PAPERS_READ_WRITE_TOKEN: 'vercel_blob_rw_testpapers_secret' }

/**
 * Answers as the host's storage does, as far as this site uses it, so that an upload can be rehearsed from the browser's
 * first question to the picture on the page without an account. It keeps everything in memory. The locked store gives out
 * nothing, not even whether it has a file, to whoever does not show its key.
 */
export async function storageStandIn(port = 0, keys = KEYS) {
  const files = new Map<string, Kept>(), locked = new Map<string, Kept>()
  /** Which files it will not take, delete or hand out at the moment, by a part of their address, and which it hands out only by half before the line breaks. A store that is called locked, and is not. How it spells the names on its own list. And what somebody else does while it takes a file. */
  const busy: { put?: RegExp; delete?: RegExp; get?: RegExp; half?: RegExp; lock?: 'broken'; spells?: (path: string) => string; meanwhile?: () => Promise<unknown> } = {}
  let base = '', taken = 0
  const about = (path: string, f: Kept, room: string) => ({ url: `${base}/${room}/${path}`, downloadUrl: `${base}/${room}/${path}?download=1`, pathname: path, size: f.data.length, contentType: f.type, contentDisposition: `inline; filename="${path.split('/').pop()}"`, cacheControl: 'public, max-age=31536000', uploadedAt: f.at, etag: `"${f.at}"` })
  const pathOf = (address: string) => decodeURIComponent(address.replace(`${base}/files/`, '').replace(`${base}/private/`, '').split('?')[0])
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, base), say = (status: number, body: unknown) => { res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(body)) }
    const refuse = (status: number, code: string, message = code) => say(status, { error: { code, message } })
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }); return res.end() }
    const tired = () => refuse(503, 'service_unavailable', 'The storage is busy')
    const token = String(req.headers.authorization ?? '').replace('Bearer ', ''), browser = token.startsWith('vercel_blob_client_')
    const room = url.pathname.match(/^\/(files|private)\//)?.[1]
    if (req.method === 'GET' && room) {
      if (room === 'private' && token !== keys.PAPERS_READ_WRITE_TOKEN && !busy.lock) return refuse(403, 'forbidden', 'Access denied, please provide a valid token for this resource.')
      const f = (room === 'private' ? locked : files).get(pathOf(base + url.pathname))
      if (busy.get?.test(url.pathname)) return tired()
      if (!f) return refuse(404, 'not_found')
      // A film is asked for in pieces. Safari plays none that comes in others than it wanted.
      const [, from, to] = String(req.headers.range ?? '').match(/^bytes=(\d+)-(\d*)$/) ?? [], last = f.data.length - 1, end = to ? Math.min(Number(to), last) : last
      if (from && Number(from) > last) { res.writeHead(416, { 'content-range': `bytes */${f.data.length}` }); return res.end() }
      const part = from ? f.data.subarray(Number(from), end + 1) : f.data
      res.writeHead(from ? 206 : 200, { 'content-type': f.type, 'content-length': part.length, 'accept-ranges': 'bytes', ...(from ? { 'content-range': `bytes ${from}-${end}/${f.data.length}` } : {}) })
      if (busy.half?.test(url.pathname)) return res.write(part.subarray(0, part.length >> 1), () => res.destroy())
      return res.end(part)
    }
    if (!browser && !token.startsWith('vercel_blob_rw_')) return refuse(403, 'forbidden')
    // The key says which of the two stores is meant. A permission for the locked one counts only when its own key has signed it.
    const shut = storeIn(token) === storeIn(keys.PAPERS_READ_WRITE_TOKEN), kept = shut ? locked : files, named = shut ? 'private' : 'files'
    if (shut && (browser ? createHmac('sha256', keys.PAPERS_READ_WRITE_TOKEN).update(partsOf(token)[1]).digest('hex') !== partsOf(token)[0] : token !== keys.PAPERS_READ_WRITE_TOKEN)) return refuse(403, 'forbidden')
    if (req.method === 'PUT') {
      const path = url.searchParams.get('pathname')!, type = String(req.headers['x-content-type'] ?? 'application/octet-stream'), data = await whole(req), access = String(req.headers['x-vercel-blob-access'])
      if (busy.put?.test(path)) return tired()
      await busy.meanwhile?.()
      if (access !== (shut ? 'private' : 'public')) return refuse(400, 'bad_request', `Cannot use ${access} access on a ${shut ? 'private' : 'public'} store.`)
      const may: Permission = browser ? permissionIn(token) : { allowOverwrite: req.headers['x-allow-overwrite'] === '1' }
      if (may.pathname && may.pathname !== path) return refuse(400, 'bad_request', '"pathname" does not match the token payload')
      if (may.allowedContentTypes && !may.allowedContentTypes.includes(type)) return refuse(400, 'bad_request', `contentType ${type} is not allowed`)
      if (may.maximumSizeInBytes && data.length > may.maximumSizeInBytes) return refuse(400, 'bad_request', `the file length cannot be greater than ${may.maximumSizeInBytes} bytes`)
      if (kept.has(path) && !may.allowOverwrite) return refuse(400, 'bad_request', 'This blob already exists')
      kept.set(path, { data, type, at: new Date().toISOString() })
      taken++
      return say(200, about(path, kept.get(path)!, named))
    }
    // A permission is for sending one file, and for nothing else.
    if (browser) return refuse(403, 'forbidden')
    if (req.method === 'POST' && url.pathname === '/delete') {
      const { urls } = JSON.parse((await whole(req)).toString()) as { urls: string[] }
      if (urls.some((u) => busy.delete?.test(pathOf(u)))) return tired()
      for (const u of urls) kept.delete(pathOf(u))
      return say(200, null)
    }
    if (req.method === 'GET' && url.searchParams.has('url')) {
      const path = pathOf(url.searchParams.get('url')!), f = kept.get(path)
      return f ? say(200, about(path, f, named)) : refuse(404, 'not_found')
    }
    if (req.method === 'GET' && url.pathname === '/') {
      const all = [...kept.keys()].filter((path) => path.startsWith(url.searchParams.get('prefix') ?? '')).sort(), from = Number(url.searchParams.get('cursor') ?? 0), to = from + Number(url.searchParams.get('limit') ?? 1000)
      return say(200, { blobs: all.slice(from, to).map((path) => ({ ...about(path, kept.get(path)!, named), pathname: busy.spells?.(path) ?? path })), hasMore: to < all.length, cursor: to < all.length ? String(to) : undefined })
    }
    return refuse(400, 'bad_request', `${req.method} ${req.url} is not known to the stand-in`)
  })
  await new Promise<void>((ready) => server.listen(port, '127.0.0.1', ready))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return {
    /** How many files it has taken in since it was asked last. */
    get taken() { const n = taken; taken = 0; return n },
    files, locked, base, busy, close: () => new Promise<void>((done) => { server.closeAllConnections(); server.close(() => done()) }),
    /** The settings with which the site uses this one instead of the real storage. */
    env: { ...keys, STORAGE_VERCEL_BLOB_BASE_URL: `${base}/files`, VERCEL_BLOB_API_URL: base, NEXT_PUBLIC_VERCEL_BLOB_API_URL: base, VERCEL_BLOB_RETRIES: '0' },
  }
}
