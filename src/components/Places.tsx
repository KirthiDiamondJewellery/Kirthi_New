import Link from 'next/link'
import { tel, whatsapp } from '@/lib/contact'
import { longDay, specialDays, specialTimes, weekLines } from '@/lib/hours'
import { addressLine, tie } from '@/lib/text'
import type { Boutique } from '@/payload-types'

/** The boutiques side by side: where each is, when it is open, and every way to reach it. A holiday is named from two weeks before. */
export function Places({ shops }: { shops: Boutique[] }) {
  const now = new Date()
  return (
    <div className="places" style={{ marginTop: 12 }}>
      {shops.map((s) => {
        const chat = whatsapp(s.whatsapp)
        return (
          <div className="place" key={s.id}>
            <h3><Link href={`/${s.slug}`}>{s.name}</Link></h3>
            <p className="sub">{tie(addressLine(s))}</p>
            <div>
              {weekLines(s.hours, true).filter((l) => !l.closed).map((l) => <p className="mono" key={l.days}>{l.days}, {tie(l.times)}</p>)}
              {specialDays(s.exceptions, now, 14).map((d, i) => <p className="note" key={d.id ?? i}>{tie(longDay(d.date))}: {tie(specialTimes(d).toLowerCase())}{d.note ? `. ${tie(d.note)}` : ''}</p>)}
            </div>
            <a href={tel(s.phone)}>{tie(s.phone)}</a>
            {chat || s.directionsUrl || s.mapUrl ? <p className="map-links">{chat ? <a className="btn" href={chat}>WhatsApp</a> : null}{' '}{s.directionsUrl ? <a className="btn" href={s.directionsUrl}>Directions</a> : null}{' '}{s.mapUrl ? <a className="btn" href={s.mapUrl}>Open the map</a> : null}</p> : null}
          </div>
        )
      })}
    </div>
  )
}
