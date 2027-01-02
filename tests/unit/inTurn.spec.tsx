// @vitest-environment jsdom
import { act, createContext, use } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { InTurn } from '@/components/admin/InTurn'

type Ask = (args: { name: string; args?: unknown }) => Promise<unknown>
const ui = vi.hoisted(() => ({ asks: null as unknown as React.Context<Ask> }))
vi.mock('@payloadcms/ui', () => {
  ui.asks = createContext<Ask>(null as never)
  return { useServerFunctions: () => ({ serverFunction: use(ui.asks) }), ServerFunctionsProvider: ({ serverFunction, children }: { serverFunction: Ask; children: React.ReactNode }) => <ui.asks value={serverFunction}>{children}</ui.asks> }
})

let ask: Ask, root: ReturnType<typeof createRoot>, answer: (state: unknown) => void
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const site: Ask = () => new Promise((done) => { answer = done }), Form = () => { ask = use(ui.asks); return null }
  root = createRoot(document.body.appendChild(document.createElement('div')))
  await act(async () => root.render(<ui.asks value={site}><InTurn><Form /></InTurn></ui.asks>))
})
afterEach(async () => { await act(async () => root.unmount()); vi.useRealTimers(); vi.unstubAllGlobals() })

const press = () => window.dispatchEvent(new Event('input')), later = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const asked = (name = 'form-state') => { const got: unknown[] = []; void ask({ name }).then((a) => got.push(a)); return got }

it('an answer that comes just after a change waits until the form has looked at that change', async () => {
  const got = asked(); await later(600); press(); await later(100); answer('boxes'); await later(400); expect(got).toEqual([])
  // Something else is changed while it waits, so it waits for that as well.
  press(); await later(500); expect(got).toEqual([])
  await later(100); expect(got).toEqual(['boxes'])
})
it('an answer is handed on at once when nothing has been changed since the question, and so is every answer that is not about boxes', async () => {
  press(); await later(250); const got = asked(); await later(50); answer('boxes'); await later(0); expect(got).toEqual(['boxes'])
  const list = asked('table-state'); press(); answer('rows'); await later(0); expect(list).toEqual(['rows'])
})
it('an answer does not fold a section that stands open, for example because it was added a moment ago', async () => {
  const row = (id: string, more = {}) => ({ id, ...more }), got: unknown[] = []
  void ask({ name: 'form-state', args: { formState: { title: {}, layout: { rows: [row('new'), row('shut', { collapsed: true })] } } } }).then((a) => got.push(a))
  // The site knows of no row that somebody has unfolded, so it calls every one of them folded, and so are those that the form does not have yet.
  answer({ state: { title: {}, layout: { rows: [row('new', { collapsed: true }), row('shut', { collapsed: true }), row('from elsewhere', { collapsed: true })] } } }); await later(0)
  expect(got).toEqual([{ state: { title: {}, layout: { rows: [row('new'), row('shut'), row('from elsewhere', { collapsed: true })] } } }])
})
it('what was typed while the site was saving is not overwritten with the words from before', async () => {
  const text = (words: string) => ({ root: { type: 'root', children: [{ text: words, format: 0 }] } }), got: unknown[] = []
  const boxes = { title: { value: 'A wedding' }, slug: { value: '' }, place: { value: undefined }, body: { value: text('Then') }, items: { value: 1, rows: [{ id: 'a' }] }, 'items.0.caption': { value: '' } }
  const stored = () => ({
    title: { value: 'A wedding', initialValue: 'A wedding', valid: true }, place: { value: null, initialValue: null },
    // The database gives the parts of a text back in an order of its own.
    body: { value: { root: { children: [{ format: 0, text: 'Then' }], type: 'root' } }, initialValue: {} },
    // These the site has made itself.
    slug: { value: 'a-wedding', initialValue: 'a-wedding' }, items: { value: 2, rows: [{ id: 'a' }, { id: 'b', addedByServer: true }] }, 'items.0.caption': { value: null }, 'items.1.caption': { value: 'New', addedByServer: true },
  })
  void ask({ name: 'form-state', args: { data: { id: 1 }, formState: boxes } }).then((a) => got.push(a)); answer({ state: stored() }); await later(0)
  const { slug, items, 'items.1.caption': added } = stored()
  expect(got).toEqual([{ state: { title: { valid: true }, place: {}, body: {}, slug, items, 'items.0.caption': {}, 'items.1.caption': added } }])
  // Every other answer is taken whole: a window that gives several entries the same words puts it in the place of what it had.
  got.length = 0; void ask({ name: 'form-state', args: { formState: boxes } }).then((a) => got.push(a)); answer({ state: stored() }); await later(0)
  expect(got).toEqual([{ state: stored() }])
})
