'use client'

import { useFormFields } from '@payloadcms/ui'

const val = (f: { value?: unknown } | undefined) => (typeof f?.value === 'string' ? f.value : '')

/** Shows how the page will look in a search result, with live counts, as the fields are typed. */
export function SeoPreview() {
  const v = useFormFields(([fields]) => ({
    seoTitle: val(fields['seo.title']), seoDescription: val(fields['seo.description']),
    title: val(fields.title) || val(fields.name) || val(fields.headline) || val(fields.question),
    fallback: val(fields.summary) || val(fields.shortDescription) || val(fields.introduction) || val(fields.answer) || val(fields.kicker),
    slug: val(fields.slug),
  }))
  const title = v.seoTitle || (v.title ? `${v.title}. Kirthi Diamond Jewellery` : 'Kirthi Diamond Jewellery')
  const description = v.seoDescription || v.fallback || 'The default description from Site settings is used.'
  return (
    <div>
      <p className="seo-counts">
        <span className={title.length > 60 ? 'over' : ''}>Title: {title.length} of about 60 characters</span>
        <span className={description.length > 155 ? 'over' : ''}>Description: {description.length} of about 155 characters</span>
      </p>
      <div className="seo-preview" aria-label="How this page may appear in a search result">
        <div className="u">kirthidiamonds.com{v.slug ? ` › ${v.slug.replace(/\//g, ' › ')}` : ''}</div>
        <div className="t">{title.length > 62 ? title.slice(0, 60) + '…' : title}</div>
        <div className="d">{description.length > 158 ? description.slice(0, 156) + '…' : description}</div>
      </div>
    </div>
  )
}
export default SeoPreview
