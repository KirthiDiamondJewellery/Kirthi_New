import type { Metadata } from 'next'
import Link from 'next/link'
import { Blocks } from '@/components/Blocks'
import { home, isLive } from '@/lib/cms'
import { pageMeta } from '@/lib/meta'
import { tie } from '@/lib/text'

export async function generateMetadata(): Promise<Metadata> {
  const h = await home()
  const meta = await pageMeta('/', { title: h.headline, description: h.kicker }, h.seo)
  return h.seo?.title ? { ...meta, title: { absolute: h.seo.title } } : meta
}

export default async function HomePage() {
  const h = tie(await home())
  const parts = (await Promise.all((h.parts ?? []).map(async (p) => ((await isLive(p.link)) ? p : null)))).filter((p) => p !== null)
  return (
    <>
      <section className="hero wrap" data-kind="home">
        <h1>{h.headline}</h1>
        {h.kicker ? <p className="sub" style={{ marginTop: 12 }}>{h.kicker}</p> : null}
      </section>
      {parts.length > 0 && (
        <nav className="parts wrap" aria-label="Parts of the house">
          <ol>
            {parts.map((p) => (
              <li key={p.link}>
                <Link href={p.link}><span className="t">{p.label}</span>{p.caption ? <span className="d">{p.caption}</span> : null}</Link>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <Blocks blocks={h.layout} />
    </>
  )
}
