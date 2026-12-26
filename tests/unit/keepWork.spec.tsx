// @vitest-environment jsdom
import { act, createContext, use, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Form as Any } from '@payloadcms/ui'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { InTurn } from '@/components/admin/InTurn'
import { KeepWork } from '@/components/admin/KeepWork'

type Boxes = Record<string, { value: unknown }>
type Ask = (args: { name: string; args: { data: object; formState: Boxes } }) => Promise<unknown>
/** A form as far as KeepWork.tsx has to do with one: how often it was sent from there, and how often its button was pressed. */
const form = vi.hoisted(() => ({ boxes: {} as Record<string, { value: unknown }>, modified: false, saving: false, sent: 0, pressed: 0, setModified: (_: boolean) => {}, setSaving: (_: boolean) => {}, ask: null as unknown }))
vi.mock('next/navigation', () => ({ useRouter: () => null }))
vi.mock('@payloadcms/ui', () => {
  const asks = createContext<unknown>(async () => null), modified = createContext(false), saving = createContext(false), still = () => false, nothing = () => {}
  const all = { getFields: () => form.boxes, setBackgroundProcessing: nothing, setModified: (m: boolean) => form.setModified(m), submit: async () => { form.sent++; return { res: { ok: true } } } }
  return {
    ConfirmationModal: () => null, ServerFunctionsProvider: ({ serverFunction, children }: { serverFunction: unknown; children: React.ReactNode }) => <asks.Provider value={serverFunction}>{children}</asks.Provider>,
    Form: ({ children }: { children: React.ReactNode }) => {
      [form.modified, form.setModified] = useState(false); [form.saving, form.setSaving] = useState(false); form.ask = use(asks)
      return <modified.Provider value={form.modified}><saving.Provider value={form.saving}><div className="form-submit"><button disabled={form.saving} onClick={() => { form.pressed++ }} /></div>{children}</saving.Provider></modified.Provider>
    },
    useConfig: () => ({ config: { routes: { api: '/api' } } }), useDocumentDrawerContext: () => ({}), useDocumentInfo: () => ({ id: 7, hasPublishedDoc: true, mostRecentVersionIsAutosaved: true }), useField: () => ({ setValue: (value: string) => { form.boxes.savedFrom = { value } } }), useForm: () => all,
    useFormBackgroundProcessing: () => use(saving), useFormModified: () => use(modified), useFormProcessing: still, useFormSubmitted: still, useModal: () => ({ openModal: nothing }), useRouteTransition: () => ({ startRouteTransition: nothing }), useServerFunctions: () => ({ serverFunction: use(asks) }),
  }
})

const Form = Any as unknown as React.FC<{ children: React.ReactNode }>
let root: ReturnType<typeof createRoot>
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] }); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  form.sent = form.pressed = 0; form.boxes = { brideName: { value: 'Test Bride' }, location: { value: null } }
  root = createRoot(document.body.appendChild(document.createElement('div')))
  await act(async () => root.render(<InTurn><Form><KeepWork /></Form></InTurn>)); await later(1)
})
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.useRealTimers(); vi.unstubAllGlobals() })

const later = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
/** The site has answered a save that began with these boxes, and the form asks for them again, as it does after every one. */
const stored = (formState: Boxes) => act(async () => { await (form.ask as Ask)({ name: 'form-state', args: { data: {}, formState } }) })

it('what was typed while two saves were on their way is still to be saved, and it is saved', async () => {
  const before = { ...form.boxes }
  form.boxes.location = { value: 'Aluva' }
  // The form has called everything saved when the second of them came back.
  expect(form.modified).toBe(false); await stored(before); expect(form.modified).toBe(true)
  await later(900); expect(form.sent).toBe(0); await later(200); expect(form.sent).toBe(1)
  // That save brings the place as well, and then it stays quiet.
  await stored(form.boxes); expect(form.modified).toBe(false); await later(3000); expect(form.sent).toBe(1)
})
it('where a save brought everything nothing is left, whatever the form said before', async () => {
  await act(async () => form.setModified(true)); await stored(form.boxes); expect(form.modified).toBe(false)
  await later(3000); expect(form.sent).toBe(0)
})
it('what another form has saved, one in a window for example, changes nothing here', async () => {
  await stored({ ...form.boxes, savedFrom: { value: 'the window' }, location: { value: 'Aluva' } }); expect(form.modified).toBe(false)
})

it('a press on “Publish” counts when a save begins or ends in the middle of it, or lasts longer than the press', async () => {
  const box = document.querySelector('.form-submit')!, button = box.querySelector('button')!, saving = (is: boolean) => act(async () => form.setSaving(is))
  /** Grey, the button lets the finger through to the box around it. And of a press that changes its colour a browser makes no click. */
  let here = () => (button.disabled ? box : button)
  document.elementFromPoint = () => here()
  const comesDown = () => document.dispatchEvent(new MouseEvent('pointerdown')), letsGo = () => document.dispatchEvent(new MouseEvent('pointerup'))
  comesDown(); await saving(true); letsGo(); expect(form.pressed).toBe(0); await saving(false); expect(form.pressed).toBe(1)
  await saving(true); comesDown(); await saving(false); letsGo(); expect(form.pressed).toBe(2)
  await saving(true); comesDown(); letsGo(); await saving(false); expect(form.pressed).toBe(3)
  // An ordinary press is the browser's own business. And whoever lets go somewhere else did not mean it.
  comesDown(); letsGo(); expect(form.pressed).toBe(3)
  comesDown(); await saving(true); here = () => document.body; letsGo(); await saving(false); expect(form.pressed).toBe(3)
})
