// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { Messages } from '@/components/admin/Messages'

const ui = vi.hoisted(() => ({ said: [] as unknown[] }))
vi.mock('@payloadcms/ui', () => ({ toast: { success: (...what: unknown[]) => ui.said.push(what), error: (...what: unknown[]) => ui.said.push(what) } }))

it('what went well goes after five seconds, and what was refused stands for the time that is set for all', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const { toast } = await import('@payloadcms/ui'), root = createRoot(document.body)
  await act(async () => root.render(<Messages>the admin</Messages>))
  toast.success('Updated successfully.'); toast.success('Sent.', { duration: 9 }); toast.error('It was refused.')
  expect([ui.said, document.body.textContent]).toEqual([[['Updated successfully.', { duration: 5000 }], ['Sent.', { duration: 9 }], ['It was refused.']], 'the admin'])
  await act(async () => root.unmount()); vi.unstubAllGlobals()
})
