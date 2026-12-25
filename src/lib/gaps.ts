import { NOT_TEXT } from './bannedVocabulary'

export type Gap = { path: string; gap: string }
type Node = { text?: unknown; type?: unknown; children?: unknown }

/** Something in square brackets with a letter in it. A figure alone, such as [1], is a note and no gap; an address may hold brackets of its own. */
const inText = (text: string, path: string): Gap[] => [...text.replace(/\bhttps?:\/\/\S+/gi, ' ').matchAll(/\[[^\][]*\p{L}[^\][]*\]/gu)].map((m) => ({ path, gap: m[0] }))
const isWords = (n: Node) => typeof n?.text === 'string' || n?.type === 'link' || n?.type === 'autolink'
const wordsOf = (n: Node): string => (typeof n?.text === 'string' ? n.text : Array.isArray(n?.children) ? n.children.map(wordsOf).join('') : n?.type === 'linebreak' ? ' ' : '')

/**
 * The texts of the house were prepared with gaps where a figure or a name is still to come: "an engagement ring at about
 * ₹[amount]". Every one that is left, wherever it stands. The words of one paragraph are read as one, since a word in
 * bold inside the brackets would otherwise cut the gap in two.
 */
export function gapsIn(value: unknown, path = ''): Gap[] {
  if (typeof value === 'string') return inText(value, path)
  if (Array.isArray(value)) return value.flatMap((v, i) => gapsIn(v, path ? `${path}.${i}` : String(i)))
  if (!value || typeof value !== 'object' || value instanceof Date) return []
  const { children } = value as Node
  if (Array.isArray(children) && children.some(isWords)) return inText(wordsOf(value as Node), path)
  return Object.entries(value).flatMap(([k, v]) => (NOT_TEXT.has(k) ? [] : gapsIn(v, path ? `${path}.${k}` : k)))
}
