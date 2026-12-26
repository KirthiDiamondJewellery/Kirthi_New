import { randomBytes, randomInt } from 'node:crypto'

/** Signs that nobody takes for one another when they are read out or written down. */
const SIGNS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
/** Ten of them: the reference of an order, and the number of a complaint. */
export const newReference = () => Array.from({ length: 10 }, () => SIGNS[randomInt(SIGNS.length)]).join('')
/** The secret address of an order: 20 random bytes. */
export const newToken = () => randomBytes(20).toString('hex')
