import { readdirSync, readFileSync } from 'node:fs'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/**
 * A buyer, a client, a colleague and the owner are not "he" or "she" in anything that somebody can read: they are "they", or
 * are named by what they do. Only the words are read here. Comments and the names of values are nobody's business.
 */
const ONE = /\b(?:he|him|his|himself|she|her|hers|herself)\b/i
/** A bride is a woman, and the box says what she herself allows. */
const KNOWN = ['as she permits']
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true, recursive: true }).filter((f) => f.isFile() && /\.tsx?$/.test(f.name)).map((f) => `${f.parentPath}/${f.name}`)
function words(file: string): string[] {
  const all: string[] = [], tree = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const look = (n: ts.Node) => { if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n) || ts.isJsxText(n)) all.push(n.text); n.forEachChild(look) }
  look(tree)
  return all
}

describe('nobody is he or she', () => {
  it('on the site, in the admin and in the mails', () => {
    const odd = files('src').flatMap((f) => words(f).filter((w) => ONE.test(w) && !KNOWN.some((k) => w.includes(k))).map((w) => `${f}: ${w.trim().slice(0, 120)}`))
    expect(odd).toEqual([])
  })
  it('in the handbook and the runbook, where a bride may be she', () => {
    const odd = ['handbook/README.md', 'runbook.md'].flatMap((f) => readFileSync(`docs/${f}`, 'utf8').split('\n').filter((l) => ONE.test(l) && !/bride/i.test(l)).map((l) => `${f}: ${l.slice(0, 120)}`))
    expect(odd).toEqual([])
  })
  it('and it would be found', () => {
    expect([ONE.test('Call the buyer. He pays today.'), ONE.test('When it is here, they pay.')]).toEqual([true, false])
  })
})
