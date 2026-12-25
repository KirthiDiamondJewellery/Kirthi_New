import Link from 'next/link'
import type { Payload } from 'payload'
import { DEFAULT_BANNED } from '@/lib/bannedVocabulary'
import { bannedInPublished } from '@/lib/publishedTexts'

/** On the page of banned words: which published texts hold one of them. Nothing is changed by itself. */
export async function WordsInUse({ payload }: { payload: Payload }) {
  const terms = ((await payload.findGlobal({ slug: 'banned-vocabulary', depth: 0 })).terms ?? []).map((t) => t.term).filter(Boolean)
  const found = await bannedInPublished(payload, terms.length ? terms : DEFAULT_BANNED)
  return (
    <div className="kd-card" style={{ margin: '4px 0 24px', maxWidth: 640 }}>
      <h3>Published texts that hold one of these words <b>{found.length}</b></h3>
      {found.length
        ? <><ul>{found.slice(0, 40).map((f) => <li key={f.area + f.id}><Link href={f.link}>{f.title}<span>{f.words.map((w) => `“${w}”`).join(', ')}</span></Link></li>)}</ul>
          {found.length > 40 ? <p>And {found.length - 40} more.</p> : null}
          <p>They stay on the site as they are. Each can be published again only once the word is gone.</p></>
        : <p>None. After you add a word and save, open this page again to see where it is in use.</p>}
    </div>
  )
}
export default WordsInUse
