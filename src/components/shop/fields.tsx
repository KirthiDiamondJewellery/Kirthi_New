import type { InputHTMLAttributes, ReactNode } from 'react'
import { tie } from '@/lib/text'

/** The date of birth has three boxes and one sentence. */
export const boxOf = (name: string) => (name.startsWith('born') ? 'born' : name)

/**
 * The fields of the forms of buying, each with its hint and with what is wrong with it: a screen reader reads out both
 * together with the field. Nothing here needs script, so a form that comes from the server can use it as well.
 */
export function fields(values: Record<string, string> = {}, wrong: Record<string, string> = {}) {
  const about = (name: string, hint?: unknown) => [hint ? `f-${name}-hint` : '', wrong[name] ? `f-${name}-error` : ''].filter(Boolean).join(' ') || undefined
  const bad = (name: string) => (wrong[name] ? true : undefined)
  /** A hint that stands there only `when` lies within what the field points to: what it points to itself is read out also while nobody can see it. */
  const aid = (name: string, hint?: ReactNode, when?: string) => <>{hint ? <span id={`f-${name}-hint`} className={when ? undefined : 'hint'}>{when ? <span className={`hint ${when}`}>{hint}</span> : hint}</span> : null}{wrong[name] ? <span id={`f-${name}-error`} className="wrong">{wrong[name]}</span> : null}</>
  const field = (name: string, label: string, hint?: ReactNode, { lines, ...rest }: { lines?: number } & InputHTMLAttributes<HTMLInputElement> = {}) => {
    const box = { id: `f-${name}`, name, defaultValue: values[name] ?? '', 'aria-describedby': about(name, hint), 'aria-invalid': bad(name) }
    return <div className="field"><label htmlFor={`f-${name}`}>{label}</label>{aid(name, hint)}{lines ? <textarea {...box} rows={lines} autoComplete={rest.autoComplete} /> : <input {...box} {...rest} />}</div>
  }
  /** One of several. `main` stands where its name is a heading of the form. `required` is for a form that the browser itself checks. */
  const choice = (name: string, legend: string, options: [value: string, label: string, note?: string][], { begins, main, required }: { begins?: string; main?: boolean; required?: boolean } = {}) => (
    <fieldset className={main ? undefined : 'choice'} role="radiogroup" aria-describedby={about(name)} aria-invalid={bad(name)}>
      <legend>{legend}</legend>{aid(name)}
      {options.map(([value, label, note], i) => <label key={value} className="tick"><input type="radio" id={i ? undefined : `f-${name}`} name={name} value={value} defaultChecked={(values[name] ?? begins) === value} required={required} /><span>{tie(label)}{note ? <small>{note}</small> : null}</span></label>)}
    </fieldset>
  )
  const tick = (name: string, label: string) => (
    <div className="field">{aid(name)}<label className="tick"><input type="checkbox" id={`f-${name}`} name={name} defaultChecked={values[name] === 'on'} aria-describedby={about(name)} aria-invalid={bad(name)} /><span>{label}</span></label></div>
  )
  /** The card of the tax department: its number, the name on it when it is written differently, and the date of birth to check it with. */
  const pan = () => (
    <>
      {field('pan', 'PAN', null, { autoComplete: 'off', autoCapitalize: 'characters', spellCheck: false, className: 'narrow' })}
      {tick('panOther', 'My name on the card is written differently.')}
      <div className="if-card"><p className="only">Only if it is written differently.</p>{field('panName', 'Name as it stands on the card', null, { autoComplete: 'off' })}</div>
      <fieldset className="choice" aria-describedby={about('born', true)}>
        <legend>Date of birth</legend>
        {aid('born', <>We need it once, to check the PAN on the tax department&rsquo;s page, and delete it then.</>)}
        <div className="born">
          {([['bornDay', 'Day', 'bday-day'], ['bornMonth', 'Month', 'bday-month'], ['bornYear', 'Year', 'bday-year']] as const).map(([name, label, fills], i) => (
            <div key={name}><label htmlFor={i ? `f-${name}` : 'f-born'}>{label}</label><input id={i ? `f-${name}` : 'f-born'} name={name} inputMode="numeric" autoComplete={fills} defaultValue={values[name] ?? ''} aria-invalid={bad('born')} /></div>
          ))}
        </div>
      </fieldset>
    </>
  )
  return { about, bad, aid, field, choice, tick, pan }
}
