import Link from 'next/link'
import type { CSSProperties } from 'react'
import { asMedia, drawn, isFilm, Media, type Room } from '@/components/Media'
import { oneShape, ratioOf } from '@/lib/photoLayout'

type Step = { id?: string | null; title: string; text?: string | null; media?: unknown; moreLabel?: string | null; moreLink?: string | null }

/** What is said at a step. A link beneath it leads on, as long as its page is there. */
export const Said = ({ step }: { step: Step }) => <><h3>{step.title}</h3>{step.text ? <p>{step.text}</p> : null}{step.moreLabel && step.moreLink ? <p className="more"><Link href={step.moreLink}>{step.moreLabel}</Link></p> : null}</>

/**
 * A story told while scrolling. When its photographs have one shape, as when one thing is taken again and again from the same
 * place, the picture keeps its place and the words go by: the line between two steps comes up with them, and uncovers the next
 * picture as it passes. The style sheet does this with the browser's own scrolling (".steps[data-held]"), so it needs no script.
 * With pictures of different shapes, in a low window and for those who ask for less motion, every step has its picture beside
 * its words. Steps without an order, such as the parts of one piece, can go without their numbers.
 */
export function Telling({ steps, room, priority, numbered = true }: { steps: Step[]; room: Room; priority?: boolean; numbered?: boolean }) {
  const pictures = steps.map((s) => { const m = asMedia(s.media); return m?.url ? m : null }), first = pictures.find(Boolean)
  const held = oneShape(pictures.map((m) => (isFilm(m) ? 'film' : m))), shape = ratioOf(first)
  // On a phone and a tablet the picture leaves 370 px of the window's height for the bars and the words, on a wide screen 136.
  const phone = held ? `clamp(20vw, ${Math.round(shape * 100)}vh - ${Math.round(shape * 370)}px, 95vw)` : 100
  const sizes = drawn(room, { share: 0.56, high: held ? shape * 87 : undefined, phone }), List = numbered ? 'ol' : 'ul'
  return (
    <div className="telling">
      <List className="steps" data-held={held ? '' : undefined} style={{ '--n': steps.length - 1, '--ratio': shape } as CSSProperties}>
        {steps.map((s, i) => (
          <li key={s.id ?? i} data-long={(s.text?.length ?? 0) + (s.moreLink ? 90 : 0) > 360 ? '' : undefined} style={{ '--k': i + 1 } as CSSProperties}>
            {pictures[i] ? <div className="shot">{held ? <div className="edge" /> : null}<div className="cut"><div className="stage"><Media media={pictures[i]} ratio={held ? `${first!.width} / ${first!.height}` : undefined} zoom sizes={sizes} priority={priority && pictures[i] === first} /></div></div></div> : null}
            <div className="lane"><div className="said">{numbered ? <span className="n">{i + 1}</span> : null}<div><Said step={s} /></div></div></div>
          </li>
        ))}
      </List>
    </div>
  )
}
