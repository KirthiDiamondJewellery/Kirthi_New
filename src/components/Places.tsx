import Link from 'next/link'
import { tel, whatsapp } from '@/lib/contact'
import { longDay, specialDays, specialTimes, weekLines } from '@/lib/hours'
import { addressLine, tie } from '@/lib/text'
import { mapThere } from '@/lib/elsewhere'
import type { Boutique } from '@/payload-types'
import { MapHere } from './MapHere'

/** The boutiques side by side: where each is, when it is open, and every way to reach it. A holiday is named from two weeks before. */
export function Places({ shops }: { shops: Boutique[] }) {
  const now = new Date()
  return (
    <div className="places" style={{ marginTop: 12 }}>
      {shops.map((s) => {
        const chat = whatsapp(s.whatsapp), map = Boolean(mapThere(s.mapEmbed)), opens = s.mapUrl && !map
        const ways = chat || s.directionsUrl || opens ? <p className="map-links">{chat ? <a className="btn" href={chat}>WhatsApp</a> : null}{' '}{s.directionsUrl ? <a className="btn" href={s.directionsUrl}>Directions</a> : null}{' '}{opens ? <a className="btn" href={s.mapUrl!}>Open the map</a> : null}</p> : null
        return (
          <div className="place" key={s.id}>
            <h3><Link href={`/${s.slug}`}>{s.name}</Link></h3>
            <p className="sub">{tie(addressLine(s))}</p>
            <div>
              {weekLines(s.hours, true).filter((l) => !l.closed).map((l) => <p className="mono" key={l.days}>{l.days}, {tie(l.times)}</p>)}
              {specialDays(s.exceptions, now, 14).map((d, i) => <p className="note" key={d.id ?? i}>{tie(longDay(d.date))}: {tie(specialTimes(d).toLowerCase())}{d.note ? `. ${tie(d.note)}` : ''}</p>)}
            </div>
            <a href={tel(s.phone)}>{tie(s.phone)}</a>
            {/* The five lines of a card stand level with those beside it, so the map belongs to the last of them. */}
            {map ? <div>{ways}<MapHere shop={s} /></div> : ways}
          </div>
        )
      })}
    </div>
  )
}
