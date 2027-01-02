import type { ReactNode } from 'react'
import type { Ask, Box } from '@/lib/orders/staffSteps'
import { Press } from './Press'

function Question({ box, id }: { box: Box; id: string }) {
  const hint = box.hint ? <small id={`${id}-hint`}>{box.hint}</small> : null
  const same = { id, name: box.name, required: box.must, 'aria-describedby': hint ? `${id}-hint` : undefined }
  const pick = (type: 'checkbox' | 'radio', value: string, label: string, on?: boolean) => (
    <label key={value} className="ko-pick"><input type={type} name={box.name} value={value} defaultChecked={on} required={box.must} /><span>{label}</span></label>
  )
  if (box.kind === 'tick') return <>{pick('checkbox', 'on', box.label)}{hint}</>
  if (box.kind === 'one') return <fieldset><legend>{box.label}</legend>{hint}{box.options.map(([value, label]) => pick('radio', value, label, value === box.value))}</fieldset>
  return (
    <>
      <label htmlFor={id}>{box.label}</label>
      {hint}
      {box.kind === 'long' ? <textarea {...same} rows={3} defaultValue={box.value} />
        : box.kind === 'list' ? <select {...same} defaultValue={box.value ?? ''}><option value="" disabled>Please choose</option>{box.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        : box.kind === 'day' ? <input {...same} type="date" defaultValue={box.value} min={box.from} max={box.to} />
        : <input {...same} type={box.keys === 'email' ? 'email' : box.keys === 'tel' ? 'tel' : 'text'} inputMode={box.keys} defaultValue={box.value} pattern={box.like?.[0]} title={box.like?.[1]} autoComplete="off" />}
    </>
  )
}

/**
 * One step: closed, only its name can be seen, and a tap opens it. What it does and what it asks for comes then, and the button
 * that does it stands beneath. So nothing that sends goods or money, or writes to the buyer, happens with one tap.
 */
export function Step({ ask, action, open, first }: { ask: Ask; action: string; /** It does no harm, and is what comes next: the button stands there at once. */ open?: boolean; /** What to do next, and not only one of many. */ first?: boolean }) {
  const form = (
    <Press action={action} button={ask.button} quiet={open && !first} page={ask.step === 'show-pan'}>
      <input type="hidden" name="do" value={ask.step} />
      {Object.entries({ ...ask.send, ...ask.since }).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {ask.mind ? <p><strong>{ask.mind}</strong></p> : null}
      {ask.says.map((line) => <p key={line}>{line}</p>)}
      {ask.boxes.map((box) => <div key={box.name} className={`ko-box${box.when ? ` ko-when-${box.when}` : ''}`}><Question box={box} id={`${ask.step}-${Object.values(ask.send ?? {}).join('-')}${box.name}`} /></div>)}
    </Press>
  )
  return open ? <div className="ko-step">{form}</div> : <details className={`ko-step${first ? ' ko-first' : ''}`}><summary>{ask.button}</summary>{form}</details>
}

/** A closed part of a screen. */
export const Block = ({ title, children }: { title: string; children: ReactNode }) => <details className="ko-block"><summary>{title}</summary><div>{children}</div></details>

export type Row = [label: string, value: ReactNode | null | undefined | false]
/** What stands beside what. A line without anything is left out. */
export const Rows = ({ rows }: { rows: Row[] }) => <dl className="ko-rows">{rows.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
