// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Turntable } from '@/components/Turntable'
import { inTurn, nearest, viewAfter } from '@/lib/turn'
import { sidesProblem } from '@/lib/turning'

const size = (width = 900, height = 900) => ({ width, height })
const many = (n: number) => Array.from({ length: n }, () => size())

describe('the photographs of a view from all sides', () => {
  it('are 8 to 72, and all of one size', () => {
    for (const n of [0, 8, 24, 72]) expect(sidesProblem(many(n)), String(n)).toBeNull()
    expect(sidesProblem(many(7))).toBe('The view from all sides needs at least 8 photographs, and 7 are there. Add the others, or take these out.')
    expect(sidesProblem(many(1))).toBe('The view from all sides needs at least 8 photographs, and 1 is there. Add the others, or take these out.')
    expect(sidesProblem(many(73))).toBe('The view from all sides takes 72 photographs at most, and 73 are there. Take out every second one, so that it still turns evenly.')
    const odd = many(9); odd[4] = size(900, 1200); odd[8] = size(899, 900)
    expect(sidesProblem(odd)).toBe('The photographs of the view from all sides have to be of one size. Row 5 and row 9 differ from the first.')
  })
  it('come so that it soon turns coarsely, and then finer: each once', () => {
    expect(inTurn(8)).toEqual([0, 4, 2, 6, 1, 3, 5, 7])
    for (const n of [9, 24, 37, 72]) expect([...inTurn(n)].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i))
  })
  it('turn once round with the width of the picture, in both directions, and stop where one lets go', () => {
    expect(viewAfter({ from: 0, moved: -100, across: 400, of: 24 })).toBe(6)
    expect(viewAfter({ from: 0, moved: 100, across: 400, of: 24 })).toBe(18)
    expect(viewAfter({ from: 23, moved: -20, across: 400, of: 24 })).toBe(0)
    expect(viewAfter({ from: 5, moved: 3, across: 400, of: 24 })).toBe(5)
    expect(viewAfter({ from: 5, moved: 50, across: 0, of: 24 })).toBe(5)
  })
  it('while some are still on their way, the nearest that is there is shown, also past the end', () => {
    expect(nearest(3, [true, false, false, false, true, false, false, false])).toBe(4)
    expect(nearest(7, [true, false, false, false, true, false, false, false])).toBe(0)
    expect(nearest(2, [false, false, false])).toBeNull()
  })
})

describe('in the gallery of a piece', () => {
  const frames = Array.from({ length: 24 }, (_, i) => `/_next/image?url=%2Fframe-${i}.webp&w=828&q=75`)
  let page: HTMLElement, root: ReturnType<typeof createRoot>, asked: string[]
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); page = document.body.appendChild(document.createElement('div')); root = createRoot(page); asked = []
    vi.stubGlobal('Image', class { src = ''; naturalWidth = 900; naturalHeight = 900; decode() { asked.push(this.src); return Promise.resolve() } })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: () => undefined, clearRect: () => undefined } as never)
  })
  afterEach(async () => { await act(async () => root.unmount()); page.remove(); vi.unstubAllGlobals(); vi.restoreAllMocks() })
  // eslint-disable-next-line @next/next/no-img-element
  const el = <Turntable frames={frames} name="A ring"><img src="/first.webp" alt="A ring from the front" /></Turntable>
  const button = (words: string) => [...page.querySelectorAll('button')].find((b) => b.textContent === words)
  const until = (ready: () => unknown) => vi.waitFor(async () => { await act(async () => {}); if (!ready()) throw new Error('not yet') }, 10_000)

  it('only the first is there before the tap, and without the script it is a photograph like the others', async () => {
    const still = renderToStaticMarkup(el)
    expect(still).toContain('/first.webp'); expect(still).not.toMatch(/frame-|Turn the piece|<canvas/)
    await act(async () => root.render(el))
    expect(button('Turn the piece')).toBeTruthy(); expect(page.innerHTML).not.toMatch(/frame-|<canvas/); expect(asked).toEqual([])
  })
  it('after it all of them come, and it turns with the keyboard and says where it is', async () => {
    await act(async () => root.render(el)); await act(async () => button('Turn the piece')!.click())
    await until(() => page.querySelector('input[type="range"]'))
    await until(() => asked.length === 24)
    const slider = page.querySelector<HTMLInputElement>('input[type="range"]')!
    expect([slider.min, slider.max, slider.value, slider.getAttribute('aria-label'), slider.getAttribute('aria-valuetext')]).toEqual(['1', '24', '1', 'Turn the piece: A ring', 'View 1 of 24'])
    expect(document.activeElement).toBe(slider)
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(slider, '5'); slider.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(slider.getAttribute('aria-valuetext')).toBe('View 5 of 24'); expect(page.textContent).toContain('View 5 of 24')
    // One finger turns it. What a second one does beside it, and what the browser takes for scrolling or enlarging, does not.
    const canvas = page.querySelector('canvas')!, says = () => slider.getAttribute('aria-valuetext')
    canvas.setPointerCapture = () => undefined; Object.defineProperty(canvas, 'clientWidth', { value: 240 })
    const finger = (type: string, pointerId: number, x: number) => act(async () => { canvas.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x }), { pointerId })) })
    await finger('pointerdown', 1, 100); await finger('pointermove', 1, 80); expect(says()).toBe('View 7 of 24')
    await finger('pointerdown', 2, 200); await finger('pointermove', 2, 230); expect(says(), 'a second finger').toBe('View 7 of 24')
    await finger('pointermove', 1, 70); expect(says(), 'the first goes on where it was').toBe('View 8 of 24')
    await finger('pointerup', 2, 230); await finger('pointermove', 1, 60); expect(says(), 'the second is lifted').toBe('View 9 of 24')
    await finger('pointerup', 1, 60); await finger('pointermove', 1, 0); expect(says()).toBe('View 9 of 24')
    await finger('pointerdown', 3, 100); await finger('pointermove', 3, 90); await finger('pointercancel', 3, 90); expect(says(), 'the page was scrolled').toBe('View 9 of 24')
    // The way back to the other photographs, for a finger, which would otherwise only turn.
    await act(async () => button('Done')!.click())
    expect(page.querySelector('canvas')).toBeNull(); expect(document.activeElement).toBe(button('Turn the piece'))
  })
})
