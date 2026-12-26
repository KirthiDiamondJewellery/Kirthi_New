import { createServer, type IncomingMessage } from 'http'
import type { AddressInfo } from 'net'

type Kept = { data: Buffer; type: string; at: string }
type Permission = { pathname?: string; maximumSizeInBytes?: number; allowedContentTypes?: string[]; validUntil?: number; allowOverwrite?: boolean }

const whole = async (req: IncomingMessage) => { const parts: Buffer[] = []; for await (const p of req) parts.push(p as Buffer); return Buffer.concat(parts) }

/** What a browser was allowed to send, as the storage reads it from the permission. */
export const permissionIn = (token: string): Permission =>
  JSON.parse(Buffer.from(Buffer.from(token.split('_')[4], 'base64').toString().split('.')[1], 'base64').toString())

/**
 * Answers as the host's storage does, as far as this site uses it, so that an upload can be rehearsed from the browser's
 * first question to the picture on the page without an account. It keeps everything in memory.
 */
export async function storageStandIn(port = 0) {
  const files = new Map<string, Kept>()
  /** Which files it will not take, delete or hand out at the moment, by a part of their address. */
  const busy: { put?: RegExp; delete?: RegExp; get?: RegExp } = {}
  let base = ''
  const about = (path: string, f: Kept) => ({ url: `${base}/files/${path}`, downloadUrl: `${base}/files/${path}?download=1`, pathname: path, size: f.data.length, contentType: f.type, contentDisposition: `inline; filename="${path.split('/').pop()}"`, cacheControl: 'public, max-age=31536000', uploadedAt: f.at, etag: `"${f.at}"` })
  const pathOf = (address: string) => decodeURIComponent(address.replace(`${base}/files/`, '').split('?')[0])
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, base), say = (status: number, body: unknown) => { res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(body)) }
    const refuse = (status: number, code: string, message = code) => say(status, { error: { code, message } })
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }); return res.end() }
    const tired = () => refuse(503, 'service_unavailable', 'The storage is busy')
    if (req.method === 'GET' && url.pathname.startsWith('/files/')) {
      const f = files.get(pathOf(base + url.pathname))
      if (busy.get?.test(url.pathname)) return tired()
      if (!f) return refuse(404, 'not_found')
      // A film is asked for in pieces. Safari plays none that comes in others than it wanted.
      const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '') ?? [], piece = from ? f.data.subarray(Number(from), to ? Number(to) + 1 : undefined) : f.data
      res.writeHead(from ? 206 : 200, { 'content-type': f.type, 'content-length': piece.length, ...(from && { 'content-range': `bytes ${from}-${Number(from) + piece.length - 1}/${f.data.length}` }) })
      return res.end(piece)
    }
    const token = String(req.headers.authorization ?? '').replace('Bearer ', ''), browser = token.startsWith('vercel_blob_client_')
    if (!browser && !token.startsWith('vercel_blob_rw_')) return refuse(403, 'forbidden')
    if (req.method === 'PUT') {
      const path = url.searchParams.get('pathname')!, type = String(req.headers['x-content-type'] ?? 'application/octet-stream'), data = await whole(req)
      if (busy.put?.test(path)) return tired()
      const may: Permission = browser ? permissionIn(token) : { allowOverwrite: req.headers['x-allow-overwrite'] === '1' }
      if (may.pathname && may.pathname !== path) return refuse(400, 'bad_request', '"pathname" does not match the token payload')
      if (may.allowedContentTypes && !may.allowedContentTypes.includes(type)) return refuse(400, 'bad_request', `contentType ${type} is not allowed`)
      if (may.maximumSizeInBytes && data.length > may.maximumSizeInBytes) return refuse(400, 'bad_request', `the file length cannot be greater than ${may.maximumSizeInBytes} bytes`)
      if (files.has(path) && !may.allowOverwrite) return refuse(400, 'bad_request', 'This blob already exists')
      files.set(path, { data, type, at: new Date().toISOString() })
      return say(200, about(path, files.get(path)!))
    }
    if (req.method === 'POST' && url.pathname === '/delete') {
      const { urls } = JSON.parse((await whole(req)).toString()) as { urls: string[] }
      if (urls.some((u) => busy.delete?.test(pathOf(u)))) return tired()
      for (const u of urls) files.delete(pathOf(u))
      return say(200, null)
    }
    if (req.method === 'GET' && url.searchParams.has('url')) {
      const path = pathOf(url.searchParams.get('url')!), f = files.get(path)
      return f ? say(200, about(path, f)) : refuse(404, 'not_found')
    }
    if (req.method === 'GET' && url.pathname === '/') {
      const all = [...files.keys()].sort(), from = Number(url.searchParams.get('cursor') ?? 0), to = from + Number(url.searchParams.get('limit') ?? 1000)
      return say(200, { blobs: all.slice(from, to).map((path) => about(path, files.get(path)!)), hasMore: to < all.length, cursor: to < all.length ? String(to) : undefined })
    }
    return refuse(400, 'bad_request', `${req.method} ${req.url} is not known to the stand-in`)
  })
  await new Promise<void>((ready) => server.listen(port, '127.0.0.1', ready))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return {
    files, base, busy, close: () => new Promise<void>((done) => { server.closeAllConnections(); server.close(() => done()) }),
    /** The settings with which the site uses this one instead of the real storage. */
    env: { BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_teststore_secret', STORAGE_VERCEL_BLOB_BASE_URL: `${base}/files`, VERCEL_BLOB_API_URL: base, NEXT_PUBLIC_VERCEL_BLOB_API_URL: base, VERCEL_BLOB_RETRIES: '0' },
  }
}
