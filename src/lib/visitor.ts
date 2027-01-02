import { createHash } from 'node:crypto'
import { BlockList, isIP } from 'node:net'
import type { PayloadRequest, Where } from 'payload'
import { noteLostRequest } from './failed'
import { ago } from './timedCall'

/** The addresses that Cloudflare itself connects from, as www.cloudflare.com/ips-v4 and /ips-v6 listed them in December 2026. */
const CLOUDFLARE = `173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22 141.101.64.0/18 108.162.192.0/18 190.93.240.0/20 188.114.96.0/20
  197.234.240.0/22 198.41.128.0/17 162.158.0.0/15 104.16.0.0/13 104.24.0.0/14 172.64.0.0/13 131.0.72.0/22
  2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32 2405:8100::/32 2a06:98c0::/29 2c0f:f248::/32`
const family = (address: string) => (address.includes(':') ? 'ipv6' : 'ipv4')
const cloudflare = new BlockList()
for (const range of CLOUDFLARE.split(/\s+/)) { const [first, bits] = range.split('/'); cloudflare.addSubnet(first, Number(bits), family(first)) }

const tidy = (address: string | null) => (address ?? '').split(',')[0].trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, '')

/**
 * The line a visitor comes over, and before it the range that this line belongs to.
 * The host sets the first two headers itself, whatever was sent to it. Anybody can write cf-connecting-ip into a request,
 * so it counts only when the connection really comes from Cloudflare, which overwrites it too.
 */
function linesOf(headers: Headers): [range: string, line: string] {
  const from = tidy(headers.get('x-real-ip') || headers.get('x-forwarded-for'))
  const address = (isIP(from) && cloudflare.check(from, family(from)) && tidy(headers.get('cf-connecting-ip'))) || from || 'unknown'
  if (!address.includes(':')) return [address, address]
  // A household has a whole range of the new, long addresses to itself. The first half belongs to the line; a firm, or anybody who asks for it, has 65,000 such lines side by side.
  const [head, tail] = address.split('::')
  const left = head ? head.split(':') : [], right = tail ? tail.split(':') : []
  const groups = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right].slice(0, 4).map((g) => g.replace(/^0+(?=.)/, ''))
  return [groups.slice(0, 3).join(':'), groups.join(':')]
}

const HALF = 16
/** What is stored beside a request instead of the address, which cannot be read from it: one half for the range, one for the line. */
export const senderOf = (headers: Headers) => linesOf(headers).map((l) => createHash('sha256').update(`${process.env.PAYLOAD_SECRET || 'dev'}:${l}`).digest('hex').slice(0, HALF)).join('')

/** From one range in an hour. A mobile network puts many of its customers into one, so this is far more than from one line. */
const PER_RANGE = 150
/** From everywhere in a day, of whatever kind, so that nobody can fill the database. The house has had a mail about it long before. */
const PER_DAY = 3000

/** Why a request is refused although its own line has not sent many: a word for the contact page, and the sentence. */
export async function tooMany(req: PayloadRequest, sender: string): Promise<[word: string, sentence: string] | null> {
  const count = async (since: number, where: Where = {}) => (await req.payload.count({ collection: 'enquiries', req, where: { and: [{ createdAt: { greater_than: ago(since) } }, where] } })).totalDocs
  const [day, range] = await Promise.all([count(24 * 3600_000), count(3600_000, { sender: { contains: sender.slice(0, HALF) } })])
  if (day >= PER_DAY) {
    noteLostRequest(new Error(`${PER_DAY} requests came in within a day. No more are stored until there are fewer.`))
    return ['down', 'Very many requests came in today, and yours could not be stored.']
  }
  return range >= PER_RANGE ? ['many', 'Too many requests have come from this connection.'] : null
}
