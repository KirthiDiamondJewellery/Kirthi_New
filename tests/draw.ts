import type { Payload } from 'payload'
import { text as read } from 'node:stream/consumers'
import { prerenderToNodeStream } from 'react-dom/static'

/** A page as the server sends it. The marks that React puts between texts are left out. */
export const draw = async (node: unknown) => (await read((await prerenderToNodeStream(node as never)).prelude as never)).replace(/<!--.*?-->/g, '')
const plain = (s: string) => s.replace(/&nbsp;|\u00a0|\s+/g, ' ').replace(/&#x27;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/ (?=[.,;:?”])/g, '').trim()
/** What somebody reads of it, on one line. */
export const words = (html: string) => plain(html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' '))
/** The texts of every element like this one, in their order: `each(html, 'h2')`, `each(html, 'a', 'class="btn')`. */
export const each = (html: string, tag: string, having = '') => [...html.matchAll(new RegExp(`<${tag}(?=[\\s>])([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))].filter((m) => m[1].includes(having)).map((m) => words(m[2]))
/** What points to something that is not on the page: the name or the hint of a field, a link within the page. And every field that has no name. */
export function loose(html: string): string[] {
  const all = (at: string) => [...html.matchAll(new RegExp(`\\s${at}="([^"]*)"`, 'g'))].flatMap((m) => m[1].split(' ')), ids = new Set(all('id'))
  const named = new Set(all('for')), fields = [...html.replace(/<label[^>]*>(?:(?!<\/label>)[\s\S])*<\/label>/g, '').matchAll(/<(?:input|select|textarea)([^>]*)>/g)].map((m) => m[1]).filter((f) => !f.includes('type="hidden"'))
  return [...[...named, ...all('aria-describedby'), ...all('aria-labelledby'), ...all('href').flatMap((h) => (/^#./.test(h) ? [h.slice(1)] : []))].filter((id) => !ids.has(id) && !['content', 'site-menu'].includes(id)), ...fields.filter((f) => !named.has(/\sid="([^"]*)"/.exec(f)?.[1] ?? '')), ...all('id').filter((id, i, a) => a.indexOf(id) !== i).map((id) => `twice: ${id}`)]
}
/** What it tells search engines, of one kind. */
export const dataOf = (html: string, type: string) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1])).find((d) => d['@type'] === type)

/** The keys of a trial, made up. With them and the tick in the settings the shop is open, and nothing can go out: no address behind them exists. */
export const TRIAL = { VERCEL_ENV: 'preview', RAZORPAY_KEY_ID: 'rzp_test_made_up', RAZORPAY_KEY_SECRET: 'made-up-secret', RAZORPAY_WEBHOOK_SECRET: 'made-up-webhook' }
/** Two boutiques, a seller, somebody for complaints and the gold rate of the day, as the house enters them. */
export async function aHouse(payload: Payload) {
  const make = (collection: string, data: object) => payload.create({ collection: collection as 'pieces', data: data as never }).then((d) => d.id)
  const shop = { streetAddress: 'A street', hours: [{ days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '10:00', closes: '19:00' }], _status: 'published' }
  const kochi = await make('boutiques', { ...shop, name: 'Test House Kochi', slug: 'kochi', locality: 'Kochi', phone: '+91 98000 00001' }), calicut = await make('boutiques', { ...shop, name: 'Test House Calicut', slug: 'calicut', locality: 'Calicut', phone: '+91 98000 00002' })
  await payload.updateGlobal({ slug: 'site-settings', data: { email: 'house@test.invalid', complaints: { name: 'Test Officer', title: 'Officer for complaints', phone: '+91 98000 00003', email: 'help@test.invalid' } } as never })
  await payload.updateGlobal({ slug: 'gold-rate', data: { rate22: 11000, rate18: 9005, rate24: 12010, rateDate: new Date().toISOString(), automatic: true } as never, context: { internal: true } })
  await payload.updateGlobal({ slug: 'selling', data: { on: true, legalName: 'Test House LLP', enquiryMonths: 13, businessForm: 'llp', companyNumber: 'AAA-0001', headOffice: 'A street, Kochi 682001', courierName: 'Test Courier', courierContract: 'C 1', courierLimit: 1000000, courierInsurer: 'Test Insurer', bankDetails: 'Test Bank, account 1' } as never, context: { internal: true } })
  return { make, kochi, calicut }
}
