import { handleEndpoints, type SanitizedConfig } from 'payload'

/** What a phone says about itself. */
export const PHONE = 'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36'

/** A browser with its cookies, which asks the site over the net as the admin does. */
export const asBrowser = (config: Promise<SanitizedConfig>, userAgent = PHONE) => {
  const jar = new Map<string, string>()
  const headers = () => new Headers({ cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), 'sec-fetch-site': 'same-origin', 'user-agent': userAgent })
  const ask = async (path: string, body?: unknown, method = 'POST') => {
    const all = headers()
    all.set('content-type', 'application/json')
    const r = await handleEndpoints({ config, request: new Request(`http://localhost${path}`, { method, headers: all, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }) })
    for (const c of r.headers.getSetCookie()) {
      const [pair, ...rest] = c.split('; '), name = pair.slice(0, pair.indexOf('=')), ends = rest.find((x) => x.startsWith('Expires='))
      if (ends && Date.parse(ends.slice(8)) <= Date.now()) jar.delete(name); else jar.set(name, pair.slice(name.length + 1))
    }
    return r
  }
  const signIn = (email: string, password: string) => ask('/api/users/login', { email, password })
  const get = async <T = Record<string, unknown>>(path: string) => (await (await ask(path, undefined, 'GET')).json()) as T
  return { jar, headers, ask, signIn, get }
}
export const says = async (r: Response) => ((await r.json()) as { errors?: { message: string }[] }).errors?.[0]?.message
