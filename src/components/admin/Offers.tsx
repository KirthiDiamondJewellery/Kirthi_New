'use client'

import { useEffect, useId, useRef } from 'react'

/** Words that the browser offers while somebody types into the box above. Payload draws the box, so the list is tied to it here. */
export function Offers({ words }: { words: string[] }) {
  const id = useId(), list = useRef<HTMLDataListElement>(null)
  useEffect(() => { list.current?.closest('.field-type')?.querySelector('input')?.setAttribute('list', id) })
  return <datalist id={id} ref={list}>{words.map((w) => <option key={w} value={w} />)}</datalist>
}
export default Offers
