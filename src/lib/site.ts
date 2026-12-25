/** The address of the site, as the setting says it and without a slash too many. Empty while there is none. */
export const siteOrigin = () => { try { return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? '').origin } catch { return '' } }

/**
 * What stands behind the name when an address is one of this site, however it is written: with http or https, with www or
 * without, in capitals, with a port nobody types, or without its beginning. Null for every other site.
 */
export function ownPath(address: string, site = siteOrigin()): string | null {
  const read = (a: string) => {
    try {
      const u = new URL(/^https?:\/\//i.test(a) ? a : `https://${a}`)
      return u.username ? null : { name: u.host.replace(/^www\./, '').replace(/\.?(:(80|443))?$/, ''), path: u.pathname + u.search + u.hash }
    } catch { return null }
  }
  const own = read(site), asked = /^\s*\//.test(address) ? null : read(address.trim())
  return own && asked?.name === own.name ? asked.path : null
}
