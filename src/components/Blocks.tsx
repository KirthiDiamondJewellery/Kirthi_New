import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { Certificate, hasCertificate } from '@/components/Certificate'
import { JsonLd } from '@/components/JsonLd'
import { alone, asMedia, Beyond, drawn, Figure, Film, firstStill, isFilm, Media, piecePicture, shapeOf, stillOf, type Room } from '@/components/Media'
import { Photographs } from '@/components/Photographs'
import { Places } from '@/components/Places'
import { hasText, Rich } from '@/components/Rich'
import { Said, Telling } from '@/components/Telling'
import { boutiques as allBoutiques, facts, isSold, navigation, people, publishedArticles, publishedCommissions, publishedPieces, publishedStories, settings, siteInfo, techniques, timeline } from '@/lib/cms'
import { chats, tel } from '@/lib/contact'
import { embedThere } from '@/lib/elsewhere'
import { filmsIn } from '@/lib/films'
import { dayInWords } from '@/lib/india'
import { ratioOf } from '@/lib/photoLayout'
import { entries } from '@/lib/shown'
import { slugify } from '@/lib/slug'
import { faqPage, person, videoObject } from '@/lib/structuredData'
import { inOrder, newestFirst } from '@/lib/stories'
import { maySpeak } from '@/lib/testimonials'
import { langOf, sentences, tie } from '@/lib/text'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Block = Record<string, any> & { blockType: string; id?: string | null }
const has = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== '')
const rich = (v: unknown) => (hasText(v) ? <Rich data={v} /> : null)

/**
 * Wraps a block in its section, with its heading on the left on wide screens, and its caption and credit.
 * A list whose heading was left empty still has a name for screen readers, so the headings inside it follow on.
 */
function Section({ b, id, label, name, children }: { b: Block; id?: string; label?: string | null; name?: string; children: ReactNode }) {
  const cls = ['wrap', b.width === 'wide' ? 'bleed' : b.width === 'full' ? 'bleed full' : '', b.tone && b.tone !== 'page' ? `tone-${b.tone}` : '', b.alignment && b.alignment !== 'start' ? `align-${b.alignment}` : ''].filter(Boolean).join(' ')
  return (
    <section className={cls} id={id} data-block={b.blockType}>
      {label ? <h2 className="sec">{label}</h2> : name ? <h2 className="vh">{name}</h2> : null}
      {children}
      {b.caption || b.credit ? <p className="note" style={{ marginTop: 10 }}>{sentences(b.caption, b.credit)}</p> : null}
    </section>
  )
}

/**
 * "Latest" goes by the day alone. The featured ones keep the order of their list, where a number set by hand comes first.
 * The page the block stands on is never one of them: "here" is its address, and "root" that of its kind.
 * What was chosen by hand stays as chosen.
 */
async function pick(b: Block, key: string, all: () => Promise<any[]>, root: string, here?: string, day?: string): Promise<any[]> {
  const dayOf = (d: any) => (day ? d[day] : null)
  if (b.mode === 'manual') return entries(b[key] as any[])
  const docs = (await all()).filter((d) => `${root}/${d.slug}` !== here)
  return (b.mode === 'featured' ? inOrder(docs.filter((d) => d.featured), dayOf) : newestFirst(docs, dayOf)).slice(0, b.limit ?? 6)
}

/** Entries chosen by hand, in the order chosen. They are looked up in the full list, which has only what is published and brings the poster frame of a film. */
function byHand<T extends { id: number }>(chosen: unknown, all: T[]): T[] {
  const ids = ((chosen ?? []) as (T | number)[]).map((c) => (typeof c === 'object' ? c?.id : c))
  return [...new Set(ids)].flatMap((id) => all.find((e) => e.id === id) ?? [])
}
const listed = <T extends { id: number }>(b: Block, key: string, all: T[]) => (b.mode === 'manual' ? byHand(b[key], all) : all)

/** The room a section was given. "Full bleed" leads photographs to the edges of the window, and leaves a list within the margins of the page. */
const roomOf = (b: Block): Room => (b.width === 'full' ? 'window' : b.width === 'wide' ? 'page' : 'column')
const listRoom = (b: Block): Room => (roomOf(b) === 'column' ? 'column' : 'page')
/** How wide a photograph by itself is drawn: as wide as was asked for, else its column, and then no taller than the window. */
const single = (b: Block, m: unknown) => (roomOf(b) === 'column' ? alone(m) : drawn(roomOf(b)))
/** How wide each of several beside each other is drawn. "phone" is its share there, in hundredths of the window. */
const beside = (room: Room, columns: number, phone?: number) => drawn(room, { share: 1 / columns, phone })
/** Two in a row on a phone. */
const HALF = 45

/** The questions of a group that are on the site. */
const asked = (b: Block) => (b.blockType === 'faqGroup' ? entries(b.faqs as any[]) : [])

/** Of a film its still, where there is no room for a film or nothing could be pressed. */
const flat = (m: unknown) => stillOf(m) ?? m

/** Whether any of these blocks shows a photograph or film of its own. The entries a block lists do not count. */
const pictured = (b: Block) => !b.hidden && [b.media, b.first, b.second, b.film, b.image, b.before, b.after, b.picture, ...(b.items ?? []).map((i: any) => i.item), ...(b.steps ?? []).map((s: any) => s.media)].some((m) => asMedia(m)?.url)
export const hasPicture = (blocks: unknown) => ((blocks ?? []) as Block[]).some(pictured)

/** "here" is the address of the page the blocks stand on, so that a list of entries does not lead back to it. "priority" is for the block with the first picture. "folded" is for questions, when the page has many. */
type Place = { here?: string; priority?: boolean; form?: ReactNode }
async function render(b: Block, { here, priority, form, id, folded }: Place & { id?: string; folded?: boolean }): Promise<ReactNode> {
  switch (b.blockType) {
    case 'hero':
      return (
        <Section b={b}>
          {b.kicker ? <p className="meta">{b.kicker}</p> : null}
          <h2 style={{ fontSize: 'clamp(36px, 6vw, 72px)' }}>{b.heading}</h2>
          {b.text ? <p className="lede" style={{ marginTop: 14 }}>{b.text}</p> : null}
          {asMedia(b.media) ? <div style={{ marginTop: 20 }}><Media media={b.media} natural sizes={single(b, b.media)} loop priority={priority} /></div> : null}
          {b.actionLabel && b.actionLink ? <p className="actions" style={{ marginTop: 18 }}><Link className="btn primary" href={b.actionLink}>{b.actionLabel}</Link></p> : null}
        </Section>
      )
    case 'richText': return hasText(b.body) ? <Section b={b}><Rich data={b.body} sizes={(m) => single(b, m)} /></Section> : null
    // Words written for this place stand instead of those the photograph has in the library, and not beside them.
    case 'image': return asMedia(b.media) ? <Section b={{ ...b, caption: null, credit: null }}><Figure media={b.media} caption={b.caption || undefined} credit={b.credit || undefined} natural zoom sizes={single(b, b.media)} priority={priority} /></Section> : null
    case 'imagePair': {
      const two = asMedia(b.first) && asMedia(b.second), sizes = two ? beside(roomOf(b), 2, HALF) : beside(roomOf(b), 1)
      return asMedia(b.first) || asMedia(b.second) ? <Section b={b}><div className={two ? 'pair' : undefined}><Figure media={b.first} zoom sizes={sizes} priority={priority} /><Figure media={b.second} zoom sizes={sizes} priority={priority && !asMedia(b.first)} /></div></Section> : null
    }
    case 'gallery': {
      const items = ((b.items ?? []) as any[]).filter((i) => asMedia(i.item))
      if (!items.length) return null
      if (b.style === 'swipe') {
        // All frames are as tall as the tallest, a film's is 4 by 5, and a lying photograph among them loses its sides. Beneath each stand its own words, and the row is as tall as the one with the most.
        const tall = Math.min(...items.map((i) => (isFilm(asMedia(i.item)) ? 0.8 : ratioOf(shapeOf(i.item)))))
        return (
          <Section b={b}>
            <div className="gallery">
              <div className="gallery-track" style={{ '--tall': tall.toFixed(3) } as CSSProperties}>{items.map((i, n) => <Figure key={i.id ?? n} media={i.item} caption={i.caption} credit={i.credit} zoom ratio={tall.toFixed(3)} sizes={drawn(roomOf(b), { high: roomOf(b) === 'column' ? 67 : undefined })} priority={priority && n === 0} />)}</div>
              <GalleryMeta count={items.length} />
            </div>
          </Section>
        )
      }
      const whole = b.style === 'sequence' || items.length === 1, row = beside(roomOf(b), items.length === 2 && roomOf(b) !== 'column' ? 2 : 3, HALF)
      return <Section b={b}><div className={b.style === 'sequence' ? 'sequence' : items.length > 1 ? 'grid-gallery' : undefined}>{items.map((i, n) => <Figure key={i.id ?? n} media={i.item} caption={i.caption} credit={i.credit} zoom natural={whole} sizes={whole ? single(b, i.item) : row} priority={priority && n === 0} />)}</div></Section>
    }
    case 'film': {
      const film = asMedia(b.film)
      return film?.url ? <Section b={b}><Film film={film} poster={b.poster} name={film.alt || b.caption} loop={b.loop} sizes={single(b, film)} priority={priority} /></Section> : null
    }
    case 'imageText': {
      const body = rich(b.body), media = asMedia(b.media)
      if (!body && !media && !b.heading) return null
      return <Section b={b}><div className={media && (body || b.heading) ? `split${b.mediaSide === 'end' ? ' flip' : ''}` : undefined}>{media ? <Media media={media} zoom sizes={beside(roomOf(b), body || b.heading ? 2 : 1)} priority={priority} /> : null}{body || b.heading ? <div>{b.heading ? <h2>{b.heading}</h2> : null}<div style={{ marginTop: 12 }}>{body}</div></div> : null}</div></Section>
    }
    case 'pullQuote': return b.quote ? <Section b={b}><blockquote><p className="quote">{b.quote}</p>{b.attribution ? <p className="mono">{b.attribution}</p> : null}</blockquote></Section> : null
    case 'scrollSequence':
    case 'processSteps': {
      const steps = (b.steps ?? []) as any[], columns = Math.min(steps.length, roomOf(b) === 'column' ? 3 : 4), numbered = b.numbered !== false, List = numbered ? 'ol' : 'ul', words = b.text ? <p className="sub">{b.text}</p> : null
      if (!steps.length) return null
      // Without a single picture there is nothing to hold, and the steps are a list like any other.
      if (b.blockType === 'scrollSequence' && steps.some((s) => asMedia(s.media)?.url)) return <Section b={b} label={b.heading}>{words}<Telling steps={steps} room={listRoom(b)} priority={priority} numbered={numbered} /></Section>
      return (
        <Section b={b} label={b.heading}>
          {words}
          <List className="rows" style={{ marginTop: 12 }}>
            {steps.map((s, i) => <li key={s.id ?? i}>{numbered ? <span className="n">{i + 1}</span> : null}<div><Said step={s} />{asMedia(s.media) ? <div style={{ marginTop: 12 }}><Media media={s.media} zoom sizes={beside(listRoom(b), columns, 80)} priority={priority && s === steps.find((x) => asMedia(x.media))} /></div> : null}</div></li>)}
          </List>
        </Section>
      )
    }
    case 'beforeAfter': {
      const before = asMedia(b.before), after = asMedia(b.after)
      if (!before && !after) return null
      if (!before || !after) return <Section b={b} label={b.heading}><Figure media={before ?? after} natural zoom sizes={single(b, before ?? after)} priority={priority} /></Section>
      return (
        <Section b={b} label={b.heading}>
          <Compare before={before} after={after} names={[b.beforeLabel || 'Before', b.afterLabel || 'After']} sizes={drawn(roomOf(b), { high: roomOf(b) === 'column' ? 84 : undefined })} priority={priority} />
        </Section>
      )
    }
    case 'certificate': {
      const its = { lab: b.laboratory, number: b.number, file: b.file }
      if (!hasCertificate(its) && !asMedia(b.image) && !b.text) return null
      return <Section b={b} label={b.heading || 'Certificate'}><div className={asMedia(b.image) ? 'cert' : undefined}>{asMedia(b.image) ? <Media media={flat(b.image)} ratio="3 / 4" zoom priority={priority} /> : null}<div><Certificate {...its} />{b.text ? <p className="sub" style={{ fontSize: 15, marginTop: 4 }}>{b.text}</p> : null}</div></div></Section>
    }
    case 'specTable': {
      const rows = ((b.rows ?? []) as any[]).filter((r) => r.label && r.value)
      return rows.length ? <Section b={b} label={b.heading}><dl className="bench">{rows.map((r, i) => <div key={r.id ?? i}><dt className="mono">{r.label}</dt><dd>{r.value}</dd></div>)}</dl></Section> : null
    }
    case 'comparisonTable': {
      const cols = (b.columns ?? []) as any[], rows = (b.rows ?? []) as any[]
      if (!cols.length || !rows.length) return null
      return <Section b={b} label={b.heading}><div className="cmp-frame" tabIndex={0} role="group" aria-label={b.heading || 'Comparison'}><table className="cmp"><thead><tr><th scope="col">{b.corner || <span className="vh">Compared</span>}</th>{cols.map((c, i) => <th key={c.id ?? i} scope="col">{c.label}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={r.id ?? i}><th scope="row">{r.label}</th>{cols.map((_, n) => <td key={n}>{r.cells?.[n]?.value ?? ''}</td>)}</tr>)}</tbody></table></div></Section>
    }
    case 'pieceSelection': {
      const items = await pick(b, 'pieces', publishedPieces, '/shop', here)
      return items.length ? <Section b={b} label={b.heading} name="Pieces"><div className="tiles">{items.map((p) => <PieceTile key={p.id} piece={p} sizes={beside(listRoom(b), 3, HALF)} />)}</div></Section> : null
    }
    case 'journalSelection': {
      const items = await pick({ ...b, articles: byHand(b.articles, await publishedArticles()) }, 'articles', publishedArticles, '/journal', here, 'publishedOn')
      return items.length ? <Section b={b} label={b.heading} name="Articles"><div className="journal-list">{items.map((a) => <ArticleCard key={a.id} article={a} />)}</div></Section> : null
    }
    case 'bridalSelection': {
      const items = await pick({ ...b, stories: byHand(b.stories, await publishedStories()) }, 'stories', publishedStories, '/brides', here, 'weddingDate')
      return items.length ? <Section b={b} label={b.heading} name="Bridal stories"><div className="stories">{items.map((s, i) => <StoryCard key={s.id} story={s} sizes={drawn(listRoom(b), { share: i ? 0.49 : 0.55, tablet: i ? 46 : 52 })} />)}</div></Section> : null
    }
    case 'commissionSelection': {
      const items = await pick({ ...b, commissions: byHand(b.commissions, await publishedCommissions()) }, 'commissions', publishedCommissions, '/bespoke', here)
      if (!items.length) return null
      return (
        <Section b={b} label={b.heading} name="Commissions">
          <div className="strip commissions">
            {items.map((c) => <Link key={c.id} href={`/bespoke/${c.slug}`}><Media media={commissionPicture(c)} sizes={beside(listRoom(b), 3, 72)} /><div><h3 lang={langOf(c.title)}>{tie(c.title, 'title')}</h3>{c.timeTaken ? <p className="meta">{tie(c.timeTaken)}</p> : null}</div></Link>)}
          </div>
        </Section>
      )
    }
    case 'people': {
      const all = tie(listed(b, 'people', await people()))
      if (!all.length) return null
      const site = await siteInfo()
      return (
        <Section b={b} label={b.heading} name="People">
          <div className="people" style={{ marginTop: 12 }}>
            {all.map((p) => (
              <div key={p.id}>
                <Media media={stillOf(p.portrait)} ratio="4 / 5" sizes={all.some((x) => x.biography) ? beside(listRoom(b), 3) : beside(listRoom(b), 4, HALF)} />
                <h3 style={{ marginTop: 8 }}>{p.name}</h3>
                <p className="note">{sentences(p.role, p.credentials)}</p>
                {p.biography ? <p className="sub">{p.biography}</p> : null}
              </div>
            ))}
          </div>
          <JsonLd data={all.filter((p) => p.role).map((p) => person(site, { name: p.name, role: p.role, credentials: p.credentials ?? undefined, image: stillOf(p.portrait)?.url ?? undefined }))} />
        </Section>
      )
    }
    case 'timeline': {
      // The year is set in letters so large that "2006 to 2010" has to break.
      const all = listed(b, 'entries', await timeline()).map((e) => ({ ...tie(e), year: e.year }))
      return all.length ? <Section b={b} label={b.heading} name="Timeline"><ol className="years">{all.map((e) => <li key={e.id}><b className={e.year.length > 5 ? 'words' : undefined}>{e.year}</b><h3>{e.title}</h3>{e.text ? <p className="sub">{e.text}</p> : null}<Media media={e.media} zoom sizes={beside(listRoom(b), all.length === 2 || all.length === 4 ? 2 : 3)} /></li>)}</ol><Films parts={all.map((e) => ({ title: e.title, media: e.media }))} /></Section> : null
    }
    case 'techniques': {
      const all = tie(listed(b, 'techniques', await techniques()))
      if (!all.length) return null
      return (
        <Section b={b} label={b.heading} name="Craft techniques">
          <div className="techniques">
            {all.map((t) => <div key={t.id}><h3>{t.name}</h3><p className="sub">{t.explanation}</p><div className="photos"><Photographs items={[...(t.photographs ?? []), { item: t.film }]} room={listRoom(b)} /></div></div>)}
          </div>
          <Films parts={all.map((t) => ({ title: t.name, media: [t.photographs, t.film] }))} />
        </Section>
      )
    }
    case 'testimonial': {
      const t = b.testimonial && typeof b.testimonial === 'object' ? b.testimonial : null
      return t && maySpeak(t) ? <Section b={b}><blockquote><p className="quote">{t.text}</p><p className="mono">{t.link ? <a className="press" href={t.link}>{t.source}</a> : t.source}{t.date ? `, ${dayInWords(t.date)}` : null}</p></blockquote></Section> : null
    }
    case 'faqGroup': {
      const faqs = asked(b)
      if (!faqs.length) return null
      return (
        <Section b={b} id={id} label={b.heading || 'Questions'}>
          {folded
            ? <div className="questions">{faqs.map((f, i) => <details key={f.id} open={i === 0}><summary><h3>{f.question}</h3></summary><p>{f.answer}</p>{rich(f.detail)}</details>)}</div>
            : <div className="rows" style={{ marginTop: 12 }}>{faqs.map((f) => <div key={f.id}><div><h3>{f.question}</h3><p>{f.answer}</p>{rich(f.detail)}</div></div>)}</div>}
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
          <Places shops={shops} />
        </Section>
      )
    }
    case 'callToAction': {
      const [shops, s, nav] = await Promise.all([allBoutiques(), settings(), navigation()])
      const label = b.label || (b.action === 'consultation' ? nav.primaryActionLabel || 'Request a consultation' : 'Read more')
      const buttons: ReactNode[] =
        b.action === 'consultation' ? [<a key="ask" className="btn primary" href="/contact" data-open="enquire" data-context={b.context || 'Consultation request'}>{label}</a>]
        : b.action === 'link' && b.link ? [<Link key="link" className="btn primary" href={b.link}>{label}</Link>]
        : b.action === 'whatsapp' ? chats(shops, s.whatsapp).map((c) => <a key={c.key} className="btn" href={c.href}>{c.label}</a>)
        : b.action === 'call' ? shops.map((s) => <a key={s.id} className="btn" href={tel(s.phone)}>Call {s.locality}</a>)
        : b.action === 'directions' ? shops.filter((s) => s.directionsUrl).map((s) => <a key={s.id} className="btn" href={s.directionsUrl!}>Directions to {s.locality}</a>)
        : []
      // A button that leads nowhere yet is left out (its page is not there, no boutique has a link to its map), and with it an invitation of which only the heading would remain.
      if (!buttons.length && !b.text) return null
      return (
        <Section b={b}>
          <div className="empty cta">
            {b.heading ? <h2>{b.heading}</h2> : null}
            {b.text ? <p className="sub">{b.text}</p> : null}
            {buttons.length ? <p className="actions">{buttons.flatMap((x, i) => (i ? [' ', x] : [x]))}</p> : null}
          </div>
        </Section>
      )
    }
    case 'enquiryForm':
      return <Section b={b} label={b.heading}>{b.text ? <p className="sub">{b.text}</p> : null}{form ?? <p className="actions" style={{ marginTop: 14 }}><a className="btn primary" href="/contact" data-open="enquire" data-context={b.context || 'Consultation request'}>{(await navigation()).primaryActionLabel || 'Request a consultation'}</a></p>}</Section>
    case 'facts': {
      const f = tie(await facts())
      const show = (b.show ?? ['leadTimes', 'pricing']) as string[]
      const times = show.includes('leadTimes') ? (f.leadTimes ?? []) : []
      const price = show.includes('pricing') ? f.pricingBasis : null
      if (!times.length && !price) return null
      return (
        <Section b={b} label={b.heading || 'Time and price'}>
          <div className="rows" style={{ marginTop: 12 }}>
            {times.map((t, i) => <div key={t.id ?? i}><div><h3>{t.item}</h3><p>{t.duration}{t.condition ? `, ${t.condition}` : ''}.</p></div></div>)}
            {price ? <div><div><h3>How a piece is priced</h3><p>{price}</p></div></div> : null}
          </div>
        </Section>
      )
    }
    case 'embed': {
      const there = embedThere(b.url), its = ratioOf(shapeOf(b.picture)) < 1 ? '9 / 16' : '16 / 9'
      return there && asMedia(b.picture)?.url ? <Section b={b}><Beyond there={there} picture={b.picture} press={there.of === 'Google' ? 'Show the map' : 'Play the film'} name={b.title} ratio={its} sizes={single(b, b.picture)} priority={priority} /></Section> : null
    }
    case 'spacer': return <div className={`space-${b.size ?? 'm'}`} aria-hidden="true" />
    case 'divider': return <hr className="rule" />
    default: return null
  }
}

/** What search engines are told about the films a block shows. */
async function Films({ parts }: { parts: { title: string; media: unknown }[] }) {
  const site = await siteInfo()
  return <JsonLd data={filmsIn(parts, { title: site.name, createdAt: '' }).map((f) => videoObject(site, f))} />
}

/** Beneath a gallery: which picture this is, and the way to the others. A finger swipes; a mouse or a keyboard has two buttons. */
export const GalleryMeta = ({ count }: { count: number }) => (count > 1 ? (
  <div className="gallery-meta mono">
    <span><span data-count>1</span> of {count}</span>{' '}
    <span className="by-finger">Swipe. Tap to enlarge</span>{' '}
    <span className="turns"><button type="button" data-turn="-1">Previous</button>{' '}<button type="button" data-turn="1">Next</button></span>
  </div>
) : null)

/** Two pictures of the same size, one over the other, with a handle to slide between them, and beneath each end what that one is. */
export function Compare({ before, after, names: [left, right], ratio = '1', sizes, priority }: { before: unknown; after: unknown; names: [string, string]; ratio?: string; sizes?: string; priority?: boolean }) {
  // The handle lies over both, so nothing beneath it can be pressed: of a film its still is compared.
  const across = { ['--across' as string]: ratio }
  return (
    <>
      <div className="compare" style={across}>
        <Media media={flat(after)} ratio={ratio} sizes={sizes} priority={priority} />
        <Media media={flat(before)} ratio={ratio} sizes={sizes} />
        <span className="divider" aria-hidden="true" />
        <input type="range" min={4} max={96} defaultValue={50} aria-label={`Slide between ${left} and ${right}`} />
      </div>
      <p className="ends" aria-hidden="true" style={across}><span>{left}</span>{' '}<span>{right}</span></p>
    </>
  )
}

/** The picture a commission is known by: the finished piece, or what there is of it. */
export const commissionPicture = (c: any) => firstStill([...(c.finished ?? []), ...(c.cad ?? []), ...(c.sketches ?? [])])

/** One entry among others of its kind, large: its picture, its title and a quiet line. Where it leads on to the next one, the picture is small (".next" in styles.css). */
const Entry = ({ href, picture, title, line, sizes }: { href: string; picture: unknown; title: string; line?: string | null; sizes?: string }) => (
  <Link className="story" href={href}><Media media={picture} sizes={sizes ?? `(min-width: 600px) ${Math.round(420 * Math.min(1, ratioOf(shapeOf(picture))))}px, 100vw`} /><div><h3 lang={langOf(title)}>{tie(title, 'title')}</h3>{line ? <p className="meta">{tie(line)}</p> : null}</div></Link>
)
export const StoryCard = ({ story: s, sizes }: { story: any; sizes?: string }) =>
  <Entry sizes={sizes} href={`/brides/${s.slug}`} picture={stillOf(s.hero)} title={s.title} line={[s.location, s.weddingDate ? new Date(s.weddingDate).getUTCFullYear() : null].filter(Boolean).join(', ')} />
export const CommissionCard = ({ commission: c }: { commission: any }) => <Entry href={`/bespoke/${c.slug}`} picture={commissionPicture(c)} title={c.title} line={c.timeTaken} />

/** The quiet line of a piece in a list. */
async function Standing({ piece }: { piece: any }) {
  const is = piece.availability === 'made-to-order' ? 'made to order' : (await isSold(piece)) ? 'sold' : 'available'
  return [piece.reference ? `Ref. ${piece.reference}` : null, is].filter(Boolean).join(', ').replace(/^./, (c: string) => c.toUpperCase())
}
export function PieceTile({ piece, sizes = drawn('column', { share: 1 / 3, phone: HALF }), priority }: { piece: any; sizes?: string; priority?: boolean }) {
  const first = piecePicture(piece)
  return (
    <Link className="tile" href={`/shop/${piece.slug}`}>
      {first ? <Media media={first} sizes={sizes} priority={priority} /> : null}
      <h3 lang={langOf(piece.name)}>{tie(piece.name, 'title')}</h3>
      {piece.id ? <p className="meta"><Standing piece={piece} /></p> : null}
    </Link>
  )
}

export function ArticleCard({ article, lead, priority }: { article: any; lead?: boolean; priority?: boolean }) {
  const cover = stillOf(article.cover)
  return (
    <Link className={`card${lead ? ' lead' : ''}`} href={`/journal/${article.slug}`} style={cover ? undefined : { gridTemplateColumns: '1fr' }}>
      {cover ? <Media media={cover} ratio={lead ? '4 / 3' : '1'} sizes={lead ? drawn('column', { share: 0.53 }) : '160px'} priority={priority} /> : null}
      <div><h3 lang={langOf(article.title)}>{tie(article.title, 'title')}</h3>{article.category ? <p className="meta">{article.category}</p> : null}{lead ? <p className="sub" style={{ marginTop: 8 }}>{tie(article.summary)}</p> : null}</div>
    </Link>
  )
}

/** The blocks of a page that are not hidden. */
export const visible = (blocks: unknown) => ((blocks ?? []) as Block[]).filter((b) => b && !b.hidden)

/**
 * Renders a page's content blocks in order. Hidden blocks, and blocks with nothing in them, leave no trace.
 * With "priority", the first picture among them is fetched before anything else: for a page with no picture above its blocks.
 * With "form", the first enquiry form stands in the page itself instead of opening from a button.
 * On a page of more than eight questions the answers are folded, so that a reader sees all the questions within a few screens, and links lead to the headings of three groups and more. A second group of the same heading goes by its number, so that every link has a place of its own.
 * Numbers are tied to what belongs to them, but not in a table: a cell that cannot break takes the room of its neighbours.
 */
export async function Blocks({ blocks, here, priority, form }: Place & { blocks: unknown }) {
  const list = visible(blocks).map((b) => (b.blockType === 'comparisonTable' ? b : tie(b))), first = priority ? list.find(pictured) : null, place = form ? list.find((b) => b.blockType === 'enquiryForm') : null
  const folded = list.reduce((n, b) => n + asked(b).length, 0) > 8, groups = folded ? list.filter((b) => b.heading && asked(b).length) : [], slugs = groups.map((g) => slugify(g.heading)), begin = groups.length > 2 ? groups[0] : null
  const places = new Map(groups.map((g, i) => [g, `questions-${slugs.indexOf(slugs[i]) === i && slugs[i] ? slugs[i] : (g.id ?? i)}`]))
  const out = await Promise.all(list.map(async (b, i) => ({ key: b.id ?? i, begins: b === begin, node: await render(b, { here, priority: b === first, form: b === place ? form : undefined, id: places.get(b), folded }) })))
  return (
    <>
      {out.filter((o) => has(o.node)).map((o) => (
        <div key={o.key} style={{ display: 'contents' }}>
          {o.begins ? <section className="wrap" data-block="jumps"><nav aria-label="Groups of questions"><ul className="foot-links">{groups.map((g, i) => <li key={g.id ?? i}><a href={`#${places.get(g)}`}>{g.heading}</a></li>)}</ul></nav></section> : null}
          {o.node}
        </div>
      ))}
    </>
  )
}
