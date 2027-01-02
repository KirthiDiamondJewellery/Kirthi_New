import type { Page } from '@playwright/test'

/** What the head of an edit screen on a phone must not do: spend the first look on what says nothing. `versions`: whether the page keeps earlier ones. */
export const headOfScreen = (page: Page, versions: boolean): Promise<string[]> => page.evaluate((versions) => {
  const seen = (e: Element | null) => Boolean(e?.checkVisibility() && e.getBoundingClientRect().height), wrong: string[] = []
  const tabs = [...document.querySelectorAll('.doc-tab')].filter(seen), left = document.querySelector('.doc-controls__content'), bar = document.querySelector('.doc-controls')!, button = document.querySelector('#action-save, #action-publish')!
  if (tabs.length === 1) wrong.push(`the tab “${tabs[0].textContent}” stands there alone and leads nowhere`)
  if (versions && tabs.length < 2) wrong.push('there is no way to the earlier versions')
  if (seen(left) && !left!.textContent?.trim()) wrong.push(`an empty band of ${Math.round(left!.getBoundingClientRect().height)} px stands above the buttons`)
  const signs = [...document.querySelectorAll('.date-time-picker')].filter((e) => e.querySelector('input:disabled') && seen(e.querySelector('.date-time-picker__icon-wrap')))
  if (signs.length) wrong.push(`${signs.length} days that are only there to be read have a cross or a calendar`)
  // The bar keeps to the top while somebody reads on, and the button that saves with it.
  const at = scrollY
  scrollTo(0, 600)
  const top = button.getBoundingClientRect().top, held = bar.getBoundingClientRect()
  scrollTo(0, at)
  if (document.documentElement.scrollHeight > innerHeight + 700 && (top < 0 || held.bottom < 20)) wrong.push(`the button that saves lies ${Math.round(-top)} px above the screen once somebody reads on`)
  return wrong
}, versions)

/** The small things in a box of choice: each is hit within 22 px of its middle to every side, unless its neighbour begins there, and none of them lies on another. */
export const choiceByFinger = (page: Page, within: string): Promise<string[]> => page.evaluate((within) => {
  const NAMES = { '.clear-indicator': 'the cross that empties it', '.dropdown-indicator': 'the arrow', '.multi-value-remove': 'the cross on one of them', '[class*="__drawer-toggler"]': 'the pencil' }
  const box = document.querySelector(within)!, wrong: string[] = []
  box.scrollIntoView({ block: 'center' })
  for (const [selector, name] of Object.entries(NAMES)) for (const e of box.querySelectorAll(selector)) {
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    const missed = [[0, 0], [-21, 0], [21, 0], [0, -21], [0, 21]].filter(([dx, dy]) => !e.contains(document.elementFromPoint(x + dx, y + dy)))
    if (missed.length) wrong.push(`${name} is ${Math.round(r.width)} × ${Math.round(r.height)} px, and a finger misses it ${missed.map(([dx, dy]) => (dx ? `${Math.abs(dx)} px to the ${dx < 0 ? 'left' : 'right'}` : dy ? `${Math.abs(dy)} px ${dy < 0 ? 'above' : 'below'}` : 'in its very middle')).join(', ')}`)
  }
  const out = Math.round(Math.max(...[...box.querySelectorAll('button')].map((b) => b.getBoundingClientRect().right)) - box.getBoundingClientRect().right)
  if (out > 1) wrong.push(`something to press sticks out ${out} px at the right`)
  return [...new Set(wrong)]
}, within)
