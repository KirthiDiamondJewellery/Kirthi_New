/** Makes an address complete without doubling one that already is. */
export const absoluteUrl = (site: string, url: string) => (/^https?:\/\//i.test(url) ? url : site.replace(/\/$/, '') + (url.startsWith('/') ? url : '/' + url))

/** A canonical address is honoured only when it stays on this site. Anything else is ignored. */
export function safeCanonical(site: string, value?: string | null): string | null {
  const v = (value ?? '').trim()
  if (!v) return null
  const base = site.replace(/\/$/, '')
  if (/^\/(?!\/)[^\s]*$/.test(v)) return base + (v === '/' ? '' : v)
  return v.startsWith(base + '/') || v === base ? v : null
}

/** One clean line: control characters removed, line breaks and runs of space collapsed. */
// eslint-disable-next-line no-control-regex
export const oneLine = (s?: string | null) => (s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
export const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s)
/** "Kochi and Calicut", "gold, diamonds and rubies". */
export const andList = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : (parts[0] ?? ''))
