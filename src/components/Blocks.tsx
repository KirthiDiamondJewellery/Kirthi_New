import { RichText } from '@payloadcms/richtext-lexical/react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { JsonLd } from '@/components/JsonLd'
import { asMedia, Figure, Media } from '@/components/Media'
import { boutiques as allBoutiques, cms, facts, publishedArticles, publishedPieces } from '@/lib/cms'
import { faqPage } from '@/lib/structuredData'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Block = Record<string, any> & { blockType: string; id?: string | null }
const has = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== '')
const rich = (v: any) => (v?.root?.children?.length ? <div className="richtext"><RichText data={v} /></div> : null)
const tel = (n: string) => `tel:${n.replace(/[^\d+]/g, '')}`

/** Wraps a block in its section, with its label on the left on wide screens, and its caption and credit. */
function Section({ b, label, children, plain }: { b: Block; label?: string | null; children: ReactNode; plain?: boolean }) {
  const cls = ['wrap', b.width === 'full' ? 'bleed' : '', b.tone && b.tone !== 'page' ? `tone-${b.tone}` : '', b.alignment && b.alignment !== 'start' ? `align-${b.alignment}` : ''].filter(Boolean).join(' ')
  return (
    <section className={cls} data-block={b.blockType} data-reveal={plain ? undefined : ''}>
      {label ? <h2 className="mono">{label}</h2> : null}
      {children}
      {b.caption || b.credit ? <p className="note" style={{ marginTop: 10 }}>{b.caption}{b.caption && b.credit ? ' · ' : ''}{b.credit}</p> : null}
    </section>
  )
}

async function pick<T>(b: Block, key: string, all: () => Promise<T[]>): Promise<T[]> {
  if (b.mode === 'manual') return ((b[key] ?? []) as any[]).filter((x) => x && typeof x === 'object' && x._status !== 'draft')
  const docs = await all()
  return (b.mode === 'featured' ? docs.filter((d: any) => d.featured) : docs).slice(0, b.limit ?? 6)
}

async function render(b: Block): Promise<ReactNode> {
  switch (b.blockType) {
    case 'hero':
      return (
        <Section b={b} plain>
          {b.kicker ? <p className="mono">{b.kicker}</p> : null}
          <h2 style={{ fontSize: 'clamp(36px, 6vw, 72px)' }}>{b.heading}</h2>
          {b.text ? <p className="lede" style={{ marginTop: 14 }}>{b.text}</p> : null}
          {asMedia(b.media) ? <div style={{ marginTop: 20 }}><Media media={b.media} sizes="100vw" loop /></div> : null}
          {b.actionLabel && b.actionLink ? <p className="actions" style={{ marginTop: 18 }}><Link className="btn primary" href={b.actionLink}>{b.actionLabel}</Link></p> : null}
        </Section>
      )
    case 'richText': { const body = rich(b.body); return body ? <Section b={b}>{body}</Section> : null }
    case 'image': return asMedia(b.media) ? <Section b={b}><Figure media={b.media} natural zoom sizes="(min-width: 900px) 70vw, 100vw" /></Section> : null
    case 'imagePair': return asMedia(b.first) || asMedia(b.second) ? <Section b={b}><div className={asMedia(b.first) && asMedia(b.second) ? 'pair' : undefined}><Figure media={b.first} zoom /><Figure media={b.second} zoom /></div></Section> : null
    case 'gallery': {
      const items = ((b.items ?? []) as any[]).filter((i) => asMedia(i.item))
      if (!items.length) return null
      if (b.style === 'swipe')
        return (
          <Section b={b}>
            <div className="gallery">
              <div className="gallery-track">{items.map((i, n) => <Media key={i.id ?? n} media={i.item} zoom sizes="100vw" />)}</div>
              {items.length > 1 ? <div className="gallery-meta"><span className="mono"><span data-count>01</span> / {String(items.length).padStart(2, '0')}</span><span className="mono">Swipe. Tap to enlarge</span></div> : null}
            </div>
          </Section>
        )
      return <Section b={b}><div className={b.style === 'sequence' ? 'split' : items.length > 1 ? 'grid-gallery' : undefined} style={b.style === 'sequence' ? { gridTemplateColumns: '1fr' } : undefined}>{items.map((i, n) => <Figure key={i.id ?? n} media={i.item} caption={i.caption} credit={i.credit} zoom natural={b.style === 'sequence'} />)}</div></Section>
    }
    case 'film': {
      const film = asMedia(b.film)
      if (!film && !b.streamUrl) return null
      const poster = asMedia(b.poster)?.url ?? asMedia(film?.poster)?.url
      return (
        <Section b={b}>
          <span className="media" style={{ ['--ratio' as string]: '16 / 9' }}>
            {b.loop
              ? <video src={film?.url ?? b.streamUrl} poster={poster ?? undefined} muted loop playsInline autoPlay preload="metadata" />
              : <video src={film?.url ?? b.streamUrl} poster={poster ?? undefined} controls playsInline preload="none" />}
          </span>
        </Section>
      )
    }
    case 'imageText': {
      const body = rich(b.body), media = asMedia(b.media)
      if (!body && !media && !b.heading) return null
      return <Section b={b}><div className={media && (body || b.heading) ? `split${b.mediaSide === 'end' ? ' flip' : ''}` : undefined}>{media ? <Media media={media} zoom /> : null}{body || b.heading ? <div>{b.heading ? <h2>{b.heading}</h2> : null}<div style={{ marginTop: 12 }}>{body}</div></div> : null}</div></Section>
    }
    case 'pullQuote': return b.quote ? <Section b={b}><blockquote><p className="quote">{b.quote}</p>{b.attribution ? <p className="mono">{b.attribution}</p> : null}</blockquote></Section> : null
    case 'scrollSequence':
    case 'processSteps': {
      const steps = (b.steps ?? []) as any[]
      if (!steps.length) return null
      return (
        <Section b={b} label={b.heading}>
          {b.text ? <p className="sub">{b.text}</p> : null}
          <ol className="rows" style={{ marginTop: 12 }}>
            {steps.map((s, i) => <li key={s.id ?? i}><span className="n">{String(i + 1).padStart(2, '0')}</span><div><h3>{s.title}</h3>{s.text ? <p>{s.text}</p> : null}{asMedia(s.media) ? <div style={{ marginTop: 12 }}><Media media={s.media} zoom /></div> : null}</div></li>)}
          </ol>
        </Section>
      )
    }
    case 'beforeAfter': {
      const before = asMedia(b.before), after = asMedia(b.after)
      if (!before && !after) return null
      if (!before || !after) return <Section b={b} label={b.heading}><Figure media={before ?? after} zoom /></Section>
      return (
        <Section b={b} label={b.heading}>
          <div className="compare" style={{ marginTop: 12 }}>
            <Media media={after} ratio="1" className="slot" />
            <Media media={before} ratio="1" className="slot" />
            <span className="divider" aria-hidden="true" />
            <input type="range" min={4} max={96} defaultValue={50} aria-label={`Slide between ${b.beforeLabel || 'before'} and ${b.afterLabel || 'after'}`} />
          </div>
        </Section>
      )
    }
    case 'certificate':
      if (!b.laboratory && !b.number && !asMedia(b.image) && !b.text) return null
      return <Section b={b} label={b.heading || 'Certificate'}><div className={asMedia(b.image) ? 'cert' : undefined}>{asMedia(b.image) ? <Media media={b.image} ratio="3 / 4" zoom /> : null}<div><h3>{[b.laboratory, b.number].filter(Boolean).join(' · ')}</h3>{b.text ? <p className="sub" style={{ fontSize: 15, marginTop: 4 }}>{b.text}</p> : null}</div></div></Section>
    case 'specTable': {
      const rows = ((b.rows ?? []) as any[]).filter((r) => r.label && r.value)
      return rows.length ? <Section b={b} label={b.heading}><dl className="bench">{rows.map((r, i) => <div key={r.id ?? i}><dt className="mono">{r.label}</dt><dd>{r.value}</dd></div>)}</dl></Section> : null
    }
    case 'comparisonTable': {
      const cols = (b.columns ?? []) as any[], rows = (b.rows ?? []) as any[]
      if (cols.length < 2 || !rows.length) return null
      return <Section b={b} label={b.heading}><table className="cmp"><thead><tr><th scope="col"><span className="vh">Compared</span></th>{cols.map((c, i) => <th key={c.id ?? i} scope="col">{c.label}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={r.id ?? i}><th scope="row">{r.label}</th>{cols.map((_, n) => <td key={n}>{r.cells?.[n]?.value ?? ''}</td>)}</tr>)}</tbody></table></Section>
    }
    case 'pieceSelection': {
      const items = await pick<any>(b, 'pieces', publishedPieces)
      return items.length ? <Section b={b} label={b.heading}><div className="tiles">{items.map((p) => <PieceTile key={p.id} piece={p} />)}</div></Section> : null
    }
    case 'journalSelection': {
      const items = await pick<any>(b, 'articles', publishedArticles)
      return items.length ? <Section b={b} label={b.heading}><div className="journal-list">{items.map((a) => <ArticleCard key={a.id} article={a} />)}</div></Section> : null
    }
    case 'bridalSelection': {
      const all = async () => (await (await cms()).find({ collection: 'bridal-stories', where: { _status: { equals: 'published' } }, sort: '-weddingDate', limit: 24, depth: 1 })).docs
      const items = await pick<any>(b, 'stories', all)
      return items.length ? <Section b={b} label={b.heading}><div className="stories">{items.map((s) => <Link key={s.id} className="story" href={`/brides/${s.slug}`}><Media media={s.hero} /><div><p className="mono">{[s.location, s.weddingDate ? new Date(s.weddingDate).getFullYear() : null].filter(Boolean).join(', ')}</p><h3 style={{ marginTop: 4 }}>{s.title}</h3></div></Link>)}</div></Section> : null
    }
    case 'testimonial': {
      const t = b.testimonial && typeof b.testimonial === 'object' ? b.testimonial : null
      return t ? <Section b={b}><blockquote><p className="quote">{t.text}</p><p className="mono">{t.link ? <a href={t.link}>{t.source}</a> : t.source}</p></blockquote></Section> : null
    }
    case 'faqGroup': {
      const faqs = ((b.faqs ?? []) as any[]).filter((f) => f && typeof f === 'object' && f._status !== 'draft')
      if (!faqs.length) return null
      return (
        <Section b={b} label={b.heading || 'Questions'}>
          <div className="rows" style={{ marginTop: 12 }}>{faqs.map((f, i) => <div key={f.id}><span className="n">{String(i + 1).padStart(2, '0')}</span><div><h3>{f.question}</h3><p>{f.answer}</p>{rich(f.detail)}</div></div>)}</div>
          <JsonLd data={faqPage(faqs.map((f) => ({ question: f.question, answer: f.answer })))} />
        </Section>
      )
    }
    case 'boutiqueCard':
    case 'map': {
      const chosen = b.blockType === 'map' ? (b.boutique && typeof b.boutique === 'object' ? [b.boutique] : []) : ((b.boutiques ?? []) as any[]).filter((x) => x && typeof x === 'object')
      const shops = chosen.length ? chosen : await allBoutiques()
      if (!shops.length) return null
      return (
        <Section b={b} label={b.blockType === 'map' ? 'Find us' : 'Visit'}>
          <div className="places" style={{ marginTop: 12 }}>
            {shops.map((s: any) => (
              <div className="place" key={s.id}>
                <h3><Link href={`/${s.slug}`}>{s.name}</Link></h3>
                <p className="sub">{s.streetAddress}, {s.locality}{s.postalCode ? ` ${s.postalCode}` : ''}</p>
                {(s.hours ?? []).map((h: any, i: number) => <p className="mono" key={i}>{h.days.length > 1 ? `${h.days[0].slice(0, 3)} to ${h.days[h.days.length - 1].slice(0, 3)}` : h.days[0]}, {h.opens} to {h.closes}</p>)}
                <a href={tel(s.phone)}>{s.phone}</a>
                {s.mapUrl || s.directionsUrl ? <p className="map-links">{s.directionsUrl ? <a className="btn" href={s.directionsUrl}>Directions</a> : null}{s.mapUrl ? <a className="btn" href={s.mapUrl}>Open the map</a> : null}</p> : null}
              </div>
            ))}
          </div>
        </Section>
      )
    }
    case 'callToAction': {
      const label = b.label || (b.action === 'consultation' ? 'Request a consultation' : b.action === 'whatsapp' ? 'WhatsApp' : b.action === 'call' ? 'Call' : b.action === 'directions' ? 'Directions' : 'Read more')
      const shops = b.action === 'call' || b.action === 'directions' ? await allBoutiques() : []
      return (
        <Section b={b}>
          <div className="empty cta">
            {b.heading ? <h2>{b.heading}</h2> : null}
            {b.text ? <p className="sub">{b.text}</p> : null}
            <p className="actions">
              {b.action === 'consultation' ? <a className="btn primary" href="/contact" data-open="enquire" data-context={b.context || 'Consultation request'}>{label}</a> : null}
              {b.action === 'link' && b.link ? <Link className="btn primary" href={b.link}>{label}</Link> : null}
              {b.action === 'call' ? shops.map((s) => <a key={s.id} className="btn" href={tel(s.phone)}>Call {s.locality}</a>) : null}
              {b.action === 'directions' ? shops.filter((s) => s.directionsUrl).map((s) => <a key={s.id} className="btn" href={s.directionsUrl!}>Directions to {s.locality}</a>) : null}
            </p>
          </div>
        </Section>
      )
    }
    case 'enquiryForm':
      return <Section b={b} label={b.heading}>{b.text ? <p className="sub">{b.text}</p> : null}<p className="actions" style={{ marginTop: 14 }}><a className="btn primary" href="/contact" data-open="enquire" data-context={b.context || 'Consultation request'}>Request a consultation</a></p></Section>
    case 'facts': {
      const f = await facts()
      const show = (b.show ?? ['leadTimes', 'pricing']) as string[]
      const times = show.includes('leadTimes') ? (f.leadTimes ?? []) : []
      const price = show.includes('pricing') ? f.pricingBasis : null
      if (!times.length && !price) return null
      return (
        <Section b={b} label={b.heading || 'Time and price'}>
          <div className="rows" style={{ marginTop: 12 }}>
            {times.map((t, i) => <div key={t.id ?? i}><span className="n">T</span><div><h3>{t.item}</h3><p>{t.duration}{t.condition ? `, ${t.condition}` : ''}.</p></div></div>)}
            {price ? <div><span className="n">P</span><div><h3>How a piece is priced</h3><p>{price}</p></div></div> : null}
          </div>
        </Section>
      )
    }
    case 'embed': return b.url ? <Section b={b}><div className="embed"><iframe src={b.url} title={b.title} loading="lazy" allowFullScreen /></div></Section> : null
    case 'spacer': return <div className={`space-${b.size ?? 'm'}`} aria-hidden="true" />
    case 'divider': return <hr className="rule" />
    default: return null
  }
}

export function PieceTile({ piece, priority }: { piece: any; priority?: boolean }) {
  const first = piece.images?.[0]?.image
  return (
    <Link className="tile" href={`/shop/${piece.slug}`}>
      {asMedia(first) ? <Media media={first} sizes="(min-width: 900px) 33vw, 50vw" priority={priority} /> : null}
      <h3>{piece.name}</h3>
      <p className="mono">{[piece.reference ? `Ref. ${piece.reference}` : null, piece.availability === 'made-to-order' ? 'Made to order' : piece.availability === 'sold' ? 'Sold' : 'Available'].filter(Boolean).join(' · ')}</p>
    </Link>
  )
}

export function ArticleCard({ article, lead, priority }: { article: any; lead?: boolean; priority?: boolean }) {
  return (
    <Link className={`card${lead ? ' lead' : ''}`} href={`/journal/${article.slug}`} style={asMedia(article.cover) ? undefined : { gridTemplateColumns: '1fr' }}>
      {asMedia(article.cover) ? <Media media={article.cover} ratio={lead ? '4 / 3' : '1'} sizes={lead ? '(min-width: 900px) 50vw, 100vw' : '160px'} priority={priority} /> : null}
      <div>{article.category ? <p className="mono">{article.category}</p> : null}<h3 style={{ marginTop: 4 }}>{article.title}</h3>{lead ? <p className="sub" style={{ marginTop: 8 }}>{article.summary}</p> : null}</div>
    </Link>
  )
}

/** Renders a page's content blocks in order. Hidden blocks, and blocks with nothing in them, leave no trace. */
export async function Blocks({ blocks }: { blocks: unknown }) {
  const list = ((blocks ?? []) as Block[]).filter((b) => b && !b.hidden)
  const out = await Promise.all(list.map(async (b, i) => ({ key: b.id ?? i, node: await render(b) })))
  return <>{out.filter((o) => has(o.node)).map((o) => <div key={o.key} style={{ display: 'contents' }}>{o.node}</div>)}</>
}
