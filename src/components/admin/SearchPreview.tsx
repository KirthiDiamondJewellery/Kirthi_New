'use client'

import { useFormFields } from '@payloadcms/ui'
import { type House, searchTitle, SHOWN, titleNote } from '@/lib/searchTitle'

const val = (f: { value?: unknown } | undefined) => (typeof f?.value === 'string' ? f.value : '')
const cut = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s)

/** The search result as it will look, with counts that follow the typing. `before` is what stands before the address of this kind of entry. */
export function SearchPreview({ house, host, before, home }: { house: House; host: string; before: string; home: boolean }) {
  const v = useFormFields(([fields]) => ({
    seoTitle: val(fields['seo.title']), seoDescription: val(fields['seo.description']),
    title: val(fields.title) || val(fields.name) || val(fields.headline) || val(fields.question),
    fallback: val(fields.summary) || val(fields.shortDescription) || val(fields.introduction) || val(fields.answer) || val(fields.kicker),
    slug: val(fields.slug),
  }))
  const own = v.seoTitle.trim() || v.title, alone = home && Boolean(v.seoTitle.trim()), note = titleNote(own, house, alone)
  const description = v.seoDescription || v.fallback
  return (
    <div>
      <p className="seo-counts">
        <span className={note.ok ? '' : 'over'}>{note.says}</span>
        <span className={description.length > 155 ? 'over' : ''}>{description ? `Description: ${description.length} of about 155 characters` : 'No description of its own'}</span>
      </p>
      <div className="seo-preview" aria-label="How this page may appear in a search result">
        <div className="u">{[host, ...`${before}${v.slug}`.split('/').filter(Boolean)].join(' › ')}</div>
        <div className="t">{cut(searchTitle(own, house, alone), SHOWN + 1)}</div>
        <div className="d">{cut(description || 'The first words of the page stand here. If it has none: its name, and the description from the site settings.', 158)}</div>
      </div>
    </div>
  )
}
