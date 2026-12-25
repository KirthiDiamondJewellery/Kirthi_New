/** The line a visitor comes over, as far as it can be told. Used for counting requests; it is stored only as a fingerprint. */
export function visitorLine(headers: Headers): string {
  // Anybody can write cf-connecting-ip into a request, so it counts only when Cloudflare stands in front. The host itself sets the other two.
  const ip = (process.env.BEHIND_CLOUDFLARE === 'yes' && headers.get('cf-connecting-ip')) || headers.get('x-real-ip') || (headers.get('x-forwarded-for') ?? '').split(',')[0]
  const address = ip.trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, '')
  if (!address.includes(':')) return address || 'unknown'
  // A household has a whole range of the new, long addresses to itself. Only the first half belongs to the line.
  const [head, tail] = address.split('::')
  const left = head ? head.split(':') : [], right = tail ? tail.split(':') : []
  return [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right].slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')
}
