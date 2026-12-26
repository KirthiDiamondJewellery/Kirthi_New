import { webkit, type Browser, type Locator, type Page } from '@playwright/test'
import sharp from 'sharp'
import { check, closeWithCheck, openChromium, until, withKey } from './lib'
import { asLargeAsShown, barriers } from './look'
import { rich, workbench } from './templates'
import { hasWebKit } from './webkit'

type Say = (m: string) => void

/**
 * How far any dot round the line of the next step is from the first dot of its row, while that line still stands beneath the picture.
 * There is only the ground and the line there. Rounded to the dots of a glass, a hair of the next picture once showed above it.
 */
async function roundTheLine(page: Page, story: Locator) {
  const clip = await story.evaluate(async (l) => {
    const next = [...l.children].find((li, i) => i && li.querySelector('.shot'))!, stage = l.querySelector('.stage')!
    scrollTo(0, next.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(stage).top) - stage.getBoundingClientRect().height - 30); await new Promise((r) => requestAnimationFrame(r))
    const box = stage.querySelector('.media')!.getBoundingClientRect(), top = next.getBoundingClientRect().top
    return top > innerHeight - 10 ? null : { x: Math.ceil(box.left) + 2, y: Math.floor(top) - 4, width: Math.floor(box.width) - 6, height: 10 }
  })
  if (!clip) return 0
  const { data, info } = await sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let most = 0
  for (let i = 0; i < data.length; i++) most = Math.max(most, Math.abs(data[i] - data[Math.floor(i / (info.width * 3)) * info.width * 3 + (i % 3)]))
  return most
}

/**
 * A story told while scrolling (".steps" in styles.css). Where its photographs have one shape, the picture keeps its place and the
 * words go by. The line that comes up with the next step uncovers the next picture: above it stands the one before, beneath it the
 * new one. Once that is whole its words stand by it, and with the last of them the picture leaves. Every picture is there before
 * its turn, and by key or through the large view one is taken to the step whose picture one has reached. For whoever asks for less
 * motion, in a low window, and with photographs of different shapes, every step has its picture above its words or beside them.
 */
export async function toldWhileScrolling(page: Page, url: string, fail: Say) {
  const open = async (width: number, height: number) => { await page.setViewportSize({ width, height }); await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(350) }
  /** The steps that do not follow each other in peace: one runs into the next, or its picture and its words lie on each other. */
  const mixed = (which: string) => page.evaluate((which) => [...document.querySelectorAll(which)].flatMap((list) => [...list.children].flatMap((li, i) => {
    const at = li.getBoundingClientRect(), last = li.previousElementSibling?.getBoundingClientRect(), shot = li.querySelector('.shot .media')?.getBoundingClientRect(), words = li.querySelector('.said > div')!.getBoundingClientRect()
    return (last && last.bottom > at.top + 1) || (shot && (innerWidth < 900 ? shot.bottom > words.top + 1 : shot.right > words.left + 1)) ? [`step ${i + 1} of “${list.closest('section')?.querySelector('h2')?.textContent ?? ''}”`] : []
  })), which)

  for (const [width, height] of [[390, 699], [320, 568], [820, 1180], [1440, 800]] as const) {
    await open(width, height)
    const say = (m: string) => fail(`at ${width}×${height} ${m}`), stories = page.locator('.steps[data-held]'), count = await stories.count()
    if (!count) return fail('No story is told while scrolling here')
    const lie = await mixed('.steps:not([data-held])')
    if (lie.length) say(`pictures of different shapes, and still these are not beside each other: ${lie.join(', ')}`)
    for (let n = 0; n < count; n++) {
      const story = stories.nth(n), name = `“${await story.evaluate((l) => l.closest('section')?.querySelector('h2')?.textContent ?? '')}”`
      await story.evaluate((l) => scrollTo(0, l.getBoundingClientRect().top + scrollY - innerHeight * 1.5))
      if (!(await until(() => story.evaluate((l) => [...l.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth)), 20000, 200))) say(`the pictures of ${name} are not there before their turn`)
      const wrong = await story.evaluate(async (list) => {
        // Arrow functions without a name: the runner would wrap others in a helper that the page does not know.
        const out = new Set<string>(), steps = [...list.children], shown = steps.filter((li) => li.querySelector('.media')), stage = list.querySelector('.stage')!, picture = stage.querySelector('.media')!
        const top = parseFloat(getComputedStyle(stage).top), high = stage.getBoundingClientRect().height, shape = parseFloat(getComputedStyle(list).getPropertyValue('--ratio'))
        const from = Math.ceil(list.getBoundingClientRect().top + scrollY - top), to = Math.floor(list.querySelector('.shot')!.getBoundingClientRect().bottom + scrollY - top - high)
        if (!(to - from >= 200)) return ['its picture does not keep its place']
        for (let y = from; y <= to; y += 31) {
          scrollTo(0, y); await new Promise((r) => requestAnimationFrame(r))
          const box = picture.getBoundingClientRect()
          if (Math.abs(box.top - top) > 1.5) out.add('its picture does not keep its place')
          if (Math.abs(box.width / box.height / shape - 1) > 0.02) out.add('its pictures are cut')
          for (const at of [box.top + 5, box.top + box.height / 2, box.bottom - 5]) {
            if (shown.some((li) => Math.abs(li.getBoundingClientRect().top - at) < 4)) continue
            const is = shown.filter((li) => li === shown[0] || li.getBoundingClientRect().top < at).at(-1)!
            if (document.elementFromPoint(box.left + box.width / 2, at)?.closest('.media') !== is.querySelector('.media')) out.add(`beneath the line of step ${steps.indexOf(is) + 1} another picture is to be seen, or none`)
          }
        }
        if (steps.some((li, i) => i && getComputedStyle(li, '::before').content === 'none')) out.add('no line stands between two steps')
        for (const a of list.querySelectorAll('.more a')) {
          scrollTo(0, a.getBoundingClientRect().top + scrollY - innerHeight * 0.8); await new Promise((r) => requestAnimationFrame(r))
          const box = a.getBoundingClientRect()
          if (box.height < 44 || !a.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))) out.add('the link of a step cannot be pressed')
        }
        for (const li of shown) {
          li.scrollIntoView(); await new Promise((r) => requestAnimationFrame(r))
          const box = picture.getBoundingClientRect(), words = li.querySelector('.said > div')!.getBoundingClientRect()
          if (Math.abs(li.getBoundingClientRect().top - box.top) > 2) out.add(`one is not taken to the place where the picture of step ${steps.indexOf(li) + 1} is whole`)
          if (innerWidth < 900 ? words.top < box.bottom + 10 || words.top > box.bottom + 60 : words.height < box.height && Math.abs(words.top + words.bottom - box.top - box.bottom) > 60) out.add(`the words of step ${steps.indexOf(li) + 1} do not stand by its picture when that is whole`)
        }
        scrollTo(0, to + 90); await new Promise((r) => requestAnimationFrame(r))
        if (Math.abs(picture.getBoundingClientRect().top - top + to + 90 - (list.querySelector('.shot')!.getBoundingClientRect().bottom + scrollY - top - high)) > 2.5) out.add('its picture does not leave with the last words')
        return [...out]
      })
      if (wrong.length) { say(`${name}: ${wrong.slice(0, 4).join('; ')}`); continue }
      const most = await roundTheLine(page, story)
      if (most > 8) say(`${name}: something of the next picture shows at the line before that has reached the picture (${most} of 255 from the ground beside it)`)
      const second = () => story.evaluate((l) => { const to = l.querySelectorAll('[data-zoom]')[1], b = to.getBoundingClientRect(); return [b.top + 5, b.bottom - 5].every((y) => to.contains(document.elementFromPoint(b.left + b.width / 2, y))) })
      const lines = () => story.evaluate((l) => [...l.children].map((li) => Math.round(li.getBoundingClientRect().top)).join(', '))
      // Safari brings what has the focus into sight a moment after the page has been told of it.
      await story.locator('[data-zoom]').first().focus(); await page.waitForTimeout(200); await page.keyboard.press('Tab'); await page.waitForTimeout(200)
      if (!(await story.evaluate((l) => document.activeElement === l.querySelectorAll('[data-zoom]')[1]))) say(`the Tab key does not lead from the first picture of ${name} to the second`)
      else if (!(await second())) say(`the second picture of ${name}, reached with the Tab key, is not to be seen whole: the steps begin at ${await lines()}`)
      if (n) continue
      await story.evaluate((l) => l.firstElementChild!.scrollIntoView()); await story.locator('[data-zoom]').first().click()
      if (!(await until(() => page.locator('#viewer').evaluate((v) => (v as HTMLDialogElement).open), 3000, 100))) { say(`the first picture of ${name} does not open in the large view`); continue }
      await page.waitForTimeout(700); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await page.waitForTimeout(700)
      if (!(await second())) say(`after the large view was turned to the second picture of ${name}, the page does not stand at its step`)
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const still = await mixed('.steps')
    if (still.length) say(`with less motion these are not simply beneath each other: ${still.join(', ')}`)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
  }
  await open(844, 390)
  const low = await mixed('.steps')
  if (low.length) fail(`on a phone on its side these are not simply beneath each other: ${low.join(', ')}`)
}

export async function toldChecks(base: string, admin: { email: string; password: string }) {
  await check('scroll-story', 'A story told while scrolling: the picture keeps its place, and each step uncovers its own', async ({ fail, note }) => {
    const { auth, post, upload } = await workbench(base, admin), made: [string, number][] = []
    const photo = async (hue: number, w: number, h: number) => { const id = await upload(`told-${hue}.jpg`, hue, { alt: `Test picture ${hue}` }, w, h); made.push(['media', id]); return id }
    try {
      const [first, second, third] = [await photo(30, 1600, 2000), await photo(120, 1600, 2000), await photo(210, 1600, 1980)], [lying, wide] = [await photo(300, 2000, 1500), await photo(75, 2000, 1500)]
      const steps = (...media: (number | null)[]) => media.map((media, i) => ({ title: `Step ${i + 1}`, text: 'What is done at this step, in two or three sentences. They are long enough to take a few lines on a phone, as those of the house do.', media, ...(i === 1 ? { moreLabel: 'What leads on from here', moreLink: '/contact' } : {}) }))
      const page = await post('/api/pages', { title: 'Told while scrolling', slug: 'verify-told', _status: 'published', layout: [
        { blockType: 'richText', body: rich('Words that stand before it. '.repeat(30)) }, { blockType: 'scrollSequence', heading: 'One ring in five stages', steps: steps(first, second, null, third, first) },
        { blockType: 'scrollSequence', heading: 'Across the page', text: 'A line beneath the heading, and steps without numbers.', numbered: false, steps: steps(lying, wide, null), width: 'wide', tone: 'deep', alignment: 'center' }, { blockType: 'scrollSequence', heading: 'Two shapes', steps: steps(first, lying, null) },
        { blockType: 'scrollSequence', heading: 'Without a picture', steps: steps(null, null) }, { blockType: 'richText', body: rich('Words that stand after it. '.repeat(60)) }] })
      if (!page.doc) return fail('Could not create the page: ' + JSON.stringify(page).slice(0, 300))
      made.push(['pages', page.doc.id])
      const url = base + '/verify-told'
      if (!(await until(async () => (await fetch(url)).status === 200, 20000, 500))) return fail('The page did not appear')
      const tried = async (browser: Browser, engine: string) => {
        try { const eye = await (await browser.newContext()).newPage(); await toldWhileScrolling(eye, url, (m) => fail(engine + m)); return eye } catch (e) { fail(`${engine}${e instanceof Error ? e.message.split('\n')[0] : e}`); return null }
      }
      const eye = await tried(await openChromium(), '')
      if (eye) { await asLargeAsShown(eye, url, fail); for (const width of [390, 1440]) { await eye.setViewportSize({ width, height: 800 }); await eye.goto(url, { waitUntil: 'load' }); for (const m of await barriers(eye)) fail(`@${width}: ${m}`) } await eye.context().browser()?.close() }
      if (hasWebKit()) await (await tried(withKey(closeWithCheck(await webkit.launch())), 'WebKit: '))?.context().browser()?.close()
      else (process.env.CI ? fail : note)('Safari’s engine is not installed on this machine, so the story was not told in it.')
      note('Five steps with one that has no picture, three across the page on a dark ground, three of different shapes and two without any, at 320, 390, 820 and 1440 px, by key, through the large view, with less motion and on a phone on its side.')
    } finally {
      for (const [collection, id] of made.reverse()) await fetch(`${base}/api/${collection}/${id}`, { method: 'DELETE', headers: auth }).catch(() => {})
    }
  })
}
