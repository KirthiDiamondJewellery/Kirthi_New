import fs from 'node:fs'

/**
 * Writes scripts/verify/schema-org.json anew, the part of the vocabulary of schema.org that this site can use: the kinds of
 * things named here with all they are a kind of, what can be said of each, and the words of the short lists. The check
 * "structured-data" judges by it. Run it when src/lib/structuredData.ts begins to speak of a kind of thing that is not here:
 * pnpm tsx scripts/schema-org.ts
 */
const FROM = 'https://schema.org/version/latest/schemaorg-current-https.jsonld'
const KINDS = ['AboutPage', 'AggregateOffer', 'Answer', 'Article', 'BlogPosting', 'Brand', 'BreadcrumbList', 'Certification', 'CollectionPage', 'ContactPage', 'ContactPoint', 'DefinedRegion', 'FAQPage', 'GeoCoordinates', 'ImageObject', 'ItemList',
  'JewelryStore', 'ListItem', 'MerchantReturnPolicy', 'MonetaryAmount', 'Offer', 'OfferShippingDetails', 'OnlineStore', 'OpeningHoursSpecification', 'Person', 'PostalAddress', 'Product', 'PropertyValue', 'QuantitativeValue', 'Question',
  'ShippingDeliveryTime', 'UnitPriceSpecification', 'VideoObject', 'WebSite']
const LISTS = ['CertificationStatusEnumeration', 'DayOfWeek', 'ItemAvailability', 'MerchantReturnEnumeration', 'OfferItemCondition', 'PriceTypeEnumeration', 'RefundTypeEnumeration', 'ReturnFeesEnumeration', 'ReturnLabelSourceEnumeration', 'ReturnMethodEnumeration']

type Ref = { '@id': string }
type Term = Ref & { '@type': string | string[]; 'rdfs:subClassOf'?: Ref | Ref[]; 'schema:domainIncludes'?: Ref | Ref[]; 'schema:rangeIncludes'?: Ref | Ref[]; 'schema:supersededBy'?: Ref }
const names = (refs?: Ref | Ref[]) => [refs ?? []].flat().map((r) => r['@id'].replace('schema:', '')).sort()

async function main() {
  const terms = ((await (await fetch(FROM)).json()) as { '@graph': Term[] })['@graph']
  const types: Record<string, [string[], Record<string, string[]>]> = {}
  const take = (kind: string) => {
    if (types[kind]) return
    const term = terms.find((t) => t['@id'] === `schema:${kind}`)
    if (!term) throw new Error(`schema.org does not know ${kind}`)
    // What has been given up for another word is left out, so that nobody goes on using it.
    const said = terms.filter((t) => t['@type'] === 'rdf:Property' && !t['schema:supersededBy'] && names(t['schema:domainIncludes']).includes(kind))
    types[kind] = [names(term['rdfs:subClassOf']).filter((n) => !n.includes(':')), Object.fromEntries(said.map((t) => [t['@id'].replace('schema:', ''), names(t['schema:rangeIncludes'])] as const).sort(([a], [b]) => (a < b ? -1 : 1)))]
    types[kind][0].forEach(take)
  }
  KINDS.forEach(take)
  const lists = Object.fromEntries(LISTS.map((list) => [list, terms.filter((t) => [t['@type']].flat().includes(`schema:${list}`)).map((t) => t['@id'].replace('schema:', '')).sort()]))
  const lines = (o: object) => Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')
  const about = `From ${FROM}, read on ${new Date().toISOString().slice(0, 10)}. The vocabulary is published under the Creative Commons Attribution-ShareAlike License 3.0. Written by scripts/schema-org.ts.`
  fs.writeFileSync('scripts/verify/schema-org.json', `{\n  "about": ${JSON.stringify(about)},\n  "types": {\n${lines(types)}\n  },\n  "lists": {\n${lines(lists)}\n  }\n}\n`)
  console.log(`${Object.keys(types).length} kinds of things, ${Object.keys(lists).length} lists.`)
}
void main()
