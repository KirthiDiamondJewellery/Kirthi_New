import type { Boutique, Order, Way } from './contract'

/** What somebody has typed, box by box. A tick is "on" or missing. */
export const readForm = (form: FormData): Record<string, string> => Object.fromEntries([...form].flatMap(([name, value]) => (typeof value === 'string' ? [[name, value]] : [])))
/** The rules of 13.5. Not built yet (builder B): no form is ever good, and no box is blamed for it. */
export const checkForm = (_values: Record<string, string>, _x: { madeToOrder: boolean; needsPan: boolean; ways: Way[]; boutiques: Boutique[]; now: Date }): { errors: Record<string, string> } | { data: Partial<Order> } => ({ errors: {} })
