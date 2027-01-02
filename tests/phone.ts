import { codeAt, halfMinute } from '../src/lib/oneTimeCode'

/** The app on somebody's phone. It knows no more than the letters it was given, and the time. */
export const keyOf = (letters: string) => Buffer.from([...letters].map((l) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(l).toString(2).padStart(5, '0')).join('').match(/.{8}/g)!.map((b) => parseInt(b, 2)))
export const codeNow = (key: Buffer, off = 0) => codeAt(key, halfMinute() + off)
/** Six figures that the app shows neither now nor a moment before or after. */
export const wrongCode = (key: Buffer) => { const right = [-1, 0, 1].map((off) => codeNow(key, off)); for (let n = 0; ; n++) { const c = String(n).padStart(6, '0'); if (!right.includes(c)) return c } }
