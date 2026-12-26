import { type JSXConvertersFunction, RichText } from '@payloadcms/richtext-lexical/react'
import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'
import { Figure, shapeOf } from '@/components/Media'
import { pathOf } from '@/lib/addresses'
import { ratioOf } from '@/lib/photoLayout'
import { tie } from '@/lib/text'

type Target = { linkType?: string | null; url?: string | null; newTab?: boolean | null; doc?: { relationTo: string; value: unknown } | null }

/** Where a link in a text leads, or nowhere: the entry is not published, or the address is not one a page may hold. */
export function hrefOf(to: Target): string | null {
  if (to.linkType === 'internal') return to.doc ? pathOf(to.doc.relationTo, to.doc.value) : null
  const url = (to.url ?? '').trim()
  return /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)\S+$/i.test(url) || url === '/' ? url : null
}

function TextLink({ to, children }: { to: Target; children: ReactNode }) {
  const href = hrefOf(to)
  if (!href) return <>{children}</>
  if (href.startsWith('/')) return <Link href={href}>{children}</Link>
  return <a href={href} {...(to.newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{children}</a>
}

type Sizes = (media: unknown) => string
/** As wide as the column of a text, and no taller than the window (styles.css). */
const inColumn: Sizes = (m) => `(min-width: 900px) min(70vw, ${Math.round(86 * ratioOf(shapeOf(m)))}vh), 100vw`

/**
 * How running text is drawn. Pictures come at the size the screen needs, with their caption. A link to an entry leads
 * to its page, and is plain text as long as that page is not there. The page's title is its only main heading.
 */
const converters = (sizes: Sizes): JSXConvertersFunction => ({ defaultConverters }) => ({
  ...defaultConverters,
  heading: ({ node, nodesToJSX }) => { const Tag = node.tag === 'h1' ? 'h2' : node.tag; return <Tag>{nodesToJSX({ nodes: node.children })}</Tag> },
  upload: ({ node }) => (node.relationTo === 'media' ? <Figure media={node.value} natural sizes={sizes(node.value)} /> : null),
  link: ({ node, nodesToJSX }) => <TextLink to={node.fields as Target}>{nodesToJSX({ nodes: node.children })}</TextLink>,
  autolink: ({ node, nodesToJSX }) => <TextLink to={node.fields as Target}>{nodesToJSX({ nodes: node.children })}</TextLink>,
  relationship: () => null,
})

type Data = ComponentProps<typeof RichText>['data']
type Node = { type?: string; text?: string; value?: unknown; children?: Node[] }
const says = (n: Node): boolean => (n.type === 'upload' ? Boolean(n.value && typeof n.value === 'object') : Boolean(n.text?.trim()) || (n.children ?? []).some(says))
/** Whether a text says anything. The editor leaves an empty paragraph behind when everything is deleted. */
export const hasText = (v: unknown) => Boolean((v as { root?: Node } | null)?.root?.children?.some(says))

/** "sizes" is for a section that gives the photographs in its text more room than the column. */
export function Rich({ data, className = '', style, sizes = inColumn }: { data: unknown; className?: string; style?: ComponentProps<'div'>['style']; sizes?: Sizes }) {
  if (!hasText(data)) return null
  return <div className={`richtext${className ? ' ' + className : ''}`} style={style}><RichText data={tie(data) as Data} converters={converters(sizes)} disableContainer /></div>
}
