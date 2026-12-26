import vocabulary from './schema-org.json'

/**
 * Judges what the pages tell machines about the house (JSON-LD): by the vocabulary of schema.org, of which the part this site
 * can use lies in schema-org.json, by what Google asks for each kind of thing, and by what the pages show to people.
 */
type Thing = Record<string, unknown>
const TYPES = vocabulary.types as unknown as Record<string, [string[], Record<string, string[]>]>
const LISTS = vocabulary.lists as Record<string, string[]>

/** A kind of thing and all it is a kind of: a JewelryStore is a Store, a LocalBusiness, an Organization, a Place and a Thing. */
const kindsOf = (type: string): string[] => [type, ...(TYPES[type]?.[0] ?? []).flatMap(kindsOf)]

/**
 * What Google shows nothing without, and what it says makes a result better, from developers.google.com/search/docs/appearance/structured-data
 * as it stood on 26 December 2026. "a|b" is one of the two, "a.b" is b of every a.
 */
const GOOGLE: Record<string, { needs: string[]; likes: string[] }> = {
  Organization: { needs: ['name', 'url'], likes: ['logo', 'description', 'contactPoint|telephone', 'sameAs'] },
  LocalBusiness: { needs: ['name', 'url', 'telephone', 'address.streetAddress', 'address.addressLocality', 'address.addressCountry'], likes: ['address.addressRegion', 'address.postalCode', 'geo.latitude', 'geo.longitude', 'openingHoursSpecification', 'image'] },
  OpeningHoursSpecification: { needs: ['opens', 'closes', 'dayOfWeek|validFrom'], likes: [] },
  WebSite: { needs: ['name', 'url'], likes: [] },
  BreadcrumbList: { needs: ['itemListElement.position', 'itemListElement.name', 'itemListElement.item'], likes: [] },
  CollectionPage: { needs: ['name', 'mainEntity.itemListElement.position', 'mainEntity.itemListElement.url'], likes: ['description'] },
  Product: { needs: ['name', 'offers'], likes: ['image', 'description', 'sku', 'material', 'brand.name'] },
  Offer: { needs: ['price|priceSpecification', 'priceCurrency|priceSpecification', 'url'], likes: [] },
  BlogPosting: { needs: ['headline', 'author.name', 'datePublished', 'dateModified'], likes: ['image', 'description'] },
  Article: { needs: ['headline', 'publisher'], likes: ['image', 'dateModified', 'description'] },
  FAQPage: { needs: ['mainEntity.name', 'mainEntity.acceptedAnswer.text'], likes: [] },
  VideoObject: { needs: ['name', 'thumbnailUrl', 'uploadDate'], likes: ['description', 'contentUrl|embedUrl', 'duration'] },
  Person: { needs: ['name'], likes: [] },
}

const isAddress = (v: string) => /^https?:\/\/[^\s/]+/.test(v) && URL.canParse(v)
const isDay = (v: string) => /^\d{4}(-\d{2}(-\d{2})?)?$/.test(v) && !Number.isNaN(Date.parse(v))
const isMoment = (v: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(v) && !Number.isNaN(Date.parse(v))
const isNumber = (v: unknown) => (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v))
/** The simple values. Anything else that a word can be followed by is a thing, or a word from a short list. */
const SIMPLE: Record<string, (v: unknown) => boolean> = {
  Text: (v) => typeof v === 'string' && v.trim() !== '', URL: (v) => typeof v === 'string' && isAddress(v), Boolean: (v) => typeof v === 'boolean',
  Number: isNumber, Integer: (v) => isNumber(v) && Number.isInteger(Number(v)), Date: (v) => typeof v === 'string' && isDay(v), DateTime: (v) => typeof v === 'string' && isMoment(v),
  Time: (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v), Duration: (v) => typeof v === 'string' && /^P(?=.)(\d+D)?(T(?=.)(\d+H)?(\d+M)?(\d+S)?)?$/.test(v),
}
/** What a word has to look like, beyond what the vocabulary says of it. */
const FORM: Record<string, [is: (v: unknown) => boolean, wants: string]> = {
  telephone: [(v) => /^\+[1-9]\d{6,14}$|^18[06]0[\d\s-]+$/.test(String(v)), 'a number with its country code'],
  email: [(v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v)), 'an e-mail address'],
  priceCurrency: [(v) => /^[A-Z]{3}$/.test(String(v)), 'three capital letters'],
  addressCountry: [(v) => /^[A-Z]{2}$/.test(String(v)), 'two capital letters'],
  price: [(v) => Number(v) > 0, 'a number above nothing'],
  // Without the hour and the time zone Search Console calls the day of a film wrong.
  uploadDate: [(v) => SIMPLE.DateTime(v), 'a day with its hour and time zone'],
}

/** Whether something is missing on the way "a.b", in one of several things as well. */
const lacks = (thing: unknown, way: string): boolean => {
  const [first, ...rest] = way.split('.')
  return [thing].flat().some((one) => {
    const is = first.split('|').map((word) => (one as Thing)?.[word]).find((v) => v !== undefined && !(Array.isArray(v) && !v.length))
    return is === undefined || (rest.length > 0 && lacks(is, rest.join('.')))
  })
}

export type Verdict = { wrong: string[]; better: string[]; named: string[]; meant: string[]; addresses: string[] }

/** One block of data: what is wrong with it, what Google would like to have as well, which things it names ("@id") and speaks of, and every address in it. */
export function judge(block: Thing): Verdict {
  const v: Verdict = { wrong: [], better: [], named: [], meant: [], addresses: [] }
  const look = (thing: Thing, at: string) => {
    const type = thing['@type']
    if (typeof thing['@id'] === 'string') {
      if (type === undefined && Object.keys(thing).length === 1) { v.meant.push(thing['@id']); return }
      v.named.push(thing['@id'])
    }
    if (typeof type !== 'string') { v.wrong.push(`${at} does not say what it is`); return }
    if (!TYPES[type]) { v.wrong.push(`unexpected type ${type}`); return }
    const kinds = kindsOf(type), rule = GOOGLE[kinds.find((k) => GOOGLE[k]) ?? '']
    for (const way of rule?.needs ?? []) if (lacks(thing, way)) v.wrong.push(`${at} is missing ${way.replace('|', ' or ')}`)
    for (const way of rule?.likes ?? []) if (lacks(thing, way)) v.better.push(`${type} without ${way.replace('|', ' or ')}`)
    // What can be bought by a click is shown among the offers of Google only with its photograph.
    if (type === 'Product' && lacks(thing, 'image') && !lacks(thing, 'offers') && !String((thing.offers as Thing).availability).endsWith('/InStoreOnly')) v.wrong.push(`${at} can be bought online and is missing image`)
    for (const [word, said] of Object.entries(thing)) {
      if (word.startsWith('@')) continue
      const range = kinds.map((k) => TYPES[k][1][word]).find(Boolean)
      if (!range) { v.wrong.push(`${at}: schema.org knows no “${word}” of a ${type}`); continue }
      for (const one of [said].flat()) {
        const where = `${at}, ${word}`
        if (one && typeof one === 'object') {
          const is = (one as Thing)['@type']
          if (typeof is === 'string' && TYPES[is] && !kindsOf(is).some((k) => range.includes(k))) v.wrong.push(`${where} is a ${is}, and has to be ${range.join(' or ')}`)
          look(one as Thing, where)
          continue
        }
        const [form, wants] = FORM[word] ?? []
        if (typeof one === 'string' && isAddress(one)) v.addresses.push(one)
        const listed = range.filter((r) => LISTS[r]).flatMap((r) => LISTS[r]), simple = range.filter((r) => SIMPLE[r])
        // Where a thing is wanted, the address of the page about it will do, as in Google's own examples of crumbs.
        if (range.length > simple.length && !listed.length) simple.push('URL')
        // A path that begins at the root means nothing to somebody who reads the data without the page.
        if (typeof one === 'string' && one.startsWith('/') && !(simple.length === 1 && simple[0] === 'Text')) v.wrong.push(`${where} is “${one}”, and has to be a whole address`)
        else if (form && !form(one)) v.wrong.push(`${where} is “${String(one)}”, and has to be ${wants}`)
        else if (!simple.some((r) => SIMPLE[r](one)) && !listed.includes(String(one).replace(/^https:\/\/schema\.org\//, ''))) v.wrong.push(`${where} is “${String(one)}”, and has to be ${range.join(' or ')}`)
      }
    }
    const row = thing.itemListElement as Thing[] | undefined
    if (Array.isArray(row)) {
      if (row.some((r, i) => r.position !== undefined && Number(r.position) !== i + 1)) v.wrong.push(`${at}: its rows are numbered ${row.map((r) => r.position).join(', ')}`)
      if (thing.numberOfItems !== undefined && Number(thing.numberOfItems) !== row.length) v.wrong.push(`${at} says ${String(thing.numberOfItems)} rows and has ${row.length}`)
    }
  }
  if (block['@context'] !== 'https://schema.org') v.wrong.push('JSON-LD without the schema.org context')
  look(block, String(block['@type']))
  return v
}

/** Words as they are read, without marks, letters of the page's code and blanks, so that two ways of writing them down can be compared. */
const bare = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&[a-z#0-9]+;/gi, ' ').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim()
const figures = (s: string) => s.replace(/\D/g, '')

/**
 * Name, address and number of a boutique are the same wherever a page shows them: in the foot, on the cards, and in the data for
 * machines. And a number that is read is the number that is called.
 */
export function sameEverywhere(pages: { path: string; html: string; jsonld: unknown[] }[]): { wrong: string[]; places: number } {
  const wrong = new Set<string>(), known = new Map<string, { path: string; address: string; number: string }>()
  const meet = (path: string, where: string, name: string, address: string, number: string) => {
    const first = known.get(bare(name))
    if (!first) { known.set(bare(name), { path, address: bare(address), number }); return }
    if (first.address !== bare(address)) wrong.add(`${path}: ${where} the address of ${bare(name)} is “${bare(address)}”, and at ${first.path} it is “${first.address}”`)
    if (first.number !== number) wrong.add(`${path}: ${where} the number of ${bare(name)} is ${number || 'missing'}, and at ${first.path} it is ${first.number || 'missing'}`)
  }
  for (const { path, html } of pages) {
    for (const [, name, address, number = ''] of html.matchAll(/<address[^>]*>\s*<strong>(.*?)<\/strong>\s*<span>(.*?)<\/span>\s*(?:<a href="tel:([^"]*)")?/gs)) meet(path, 'in the foot', name, address, number)
    for (const [, name, address, number = ''] of html.matchAll(/<div class="place">\s*<h3>(.*?)<\/h3>\s*<p class="sub">(.*?)<\/p>.*?<a href="tel:([^"]*)"/gs)) meet(path, 'on its card', name, address, number)
    for (const [, to, shown] of html.matchAll(/<a\b[^>]*\bhref="tel:([^"]*)"[^>]*>(.*?)<\/a>/gs)) {
      const [calls, reads] = [figures(to), figures(bare(shown))]
      if (reads.length > 3 && calls.slice(-10) !== reads.slice(-10)) wrong.add(`${path}: “${bare(shown)}” calls ${to}`)
    }
  }
  const numbers = [...known.values()].map((k) => k.number)
  for (const { path, html, jsonld } of pages) for (const block of jsonld as Thing[]) {
    for (const point of [(block.contactPoint as Thing[] | undefined) ?? []].flat()) if (numbers.length && !numbers.includes(String(point.telephone))) wrong.add(`${path}: ${String(block['@type'])} names the number ${String(point.telephone)}, which stands on no page`)
    if (block['@type'] !== 'JewelryStore' || !known.size) continue
    const shown = known.get(bare(String(block.name))), address = (block.address ?? {}) as Thing
    if (!shown) { wrong.add(`${path}: the data speak of “${String(block.name)}”, a name that no page shows`); continue }
    if (shown.number !== block.telephone) wrong.add(`${path}: in the data the number of ${bare(String(block.name))} is ${String(block.telephone)}, and at ${shown.path} it is ${shown.number || 'missing'}`)
    const beneathItsName = bare(html.match(/<address class="sub"[^>]*>(.*?)<\/address>/s)?.[1] ?? '')
    for (const part of ['streetAddress', 'addressLocality', 'postalCode']) for (const [where, whole] of [[shown.path, shown.address], ...(beneathItsName ? [[`the head of ${path}`, beneathItsName]] : [])]) {
      if (address[part] && !whole.includes(bare(String(address[part])))) wrong.add(`${path}: in the data ${part} of ${bare(String(block.name))} is “${String(address[part])}”, and at ${where} the address is “${whole}”`)
    }
  }
  return { wrong: [...wrong], places: known.size }
}
