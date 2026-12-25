/** The entry as data for search engines. The blanks that keep a number on its line (text.ts) are for the eye alone, and ordinary ones here. */
export function JsonLd({ data }: { data: object | null | (object | null)[] }) {
  const items = (Array.isArray(data) ? data : [data]).filter(Boolean)
  if (!items.length) return null
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(items.length === 1 ? items[0] : items).replace(/</g, '\\u003c').replace(/\u00a0/g, ' ') }} />
}
