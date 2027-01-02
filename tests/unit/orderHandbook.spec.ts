import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Order, PieceCopy } from '@/lib/orders/contract'
import { askOrder, askPiece, ORDER_STEPS, PIECE_STEPS } from '@/lib/orders/staffSteps'
import { alarm, anOrder, aSite, asNow } from '../shop'

/** Staff look for the words of the handbook on their screens, so a name there has to be the name here. The handbook writes the plain apostrophe. */
const plain = (text: string) => text.replaceAll('’', "'")
const handbook = readFileSync('docs/handbook/README.md', 'utf8'), chapter = handbook.match(/^## Orders\n([^]*?)^## /m)?.[1] ?? ''
const bold = [...chapter.matchAll(/\*\*(.+?)\*\*/g)].map((m) => m[1])
/** "**A part goes back,** for example …" begins a point of a list. Every other bold word is the name of a button, a box, a tab or a card. */
const names = [...new Set(bold.filter((words) => !/[.,:]$/.test(words)))]
const source = plain((readdirSync('src', { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(path.join('src', f), 'utf8')).join('\n'))
const onScreen = (name: string) => [["'", "'"], ['>', '<'], ['"', '"']].some(([before, after]) => source.includes(before + name + after))

describe('the chapter on orders in the handbook', () => {
  it('calls everything by the name that stands on the screen', () => {
    expect(names.length).toBeGreaterThan(50)
    expect(names.filter((name) => !onScreen(name))).toEqual([])
  })
  it('names every button that staff can press', () => {
    const pieceCopy = { name: 'Lotus ring', liesAt: 1, days: 14, hallmark: 'huid', stones: [] as string[] } as unknown as PieceCopy, site = aSite()
    const orders = ([{ state: 'paid' }, { state: 'paid', madeToOrder: true }, { state: 'sent' }, { state: 'sent', delivery: 'collect', collectAt: 1 }, { attempt: 'wrong' }, { state: 'delivered', dispute: 'lost', refundSeen: 1 }] as Partial<Order>[]).map((x) => asNow(anOrder({ pieceCopy, ...x }), [alarm('wish')]))
    const asks = [...ORDER_STEPS.flatMap((step) => orders.flatMap((x) => askOrder(step, x, site))), ...PIECE_STEPS.flatMap((step) => askPiece(step, { holder: orders[0].order, site, needsPan: true, staff: true }))]
    expect(new Set(asks.map((a) => a.step)).size).toBe(new Set([...ORDER_STEPS, ...PIECE_STEPS]).size)
    expect([...new Set(asks.map((a) => plain(a.button)))].filter((button) => !names.includes(button))).toEqual([])
  })
})

describe('the handbook', () => {
  it('leads to parts of its own, and to files and pictures that are there', () => {
    const parts = [...handbook.matchAll(/^##+ (.+)$/gm)].map((m) => `#${m[1].toLowerCase().replace(/[^\w -]/g, '').replaceAll(' ', '-')}`)
    const links = [...handbook.matchAll(/(!?)\[[^\]]+\]\(([^)]+)\)/g)].map(([, picture, to]) => ({ picture, to }))
    expect(links.length).toBeGreaterThan(20)
    expect(links.filter(({ picture, to }) => (!picture && to.startsWith('#') ? !parts.includes(to) : !existsSync(path.join('docs/handbook', to)))).map(({ to }) => to)).toEqual([])
  })
})
