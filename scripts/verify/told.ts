import { webkit, type Browser, type Locator, type Page } from '@playwright/test'
import sharp from 'sharp'
import { check, closeWithCheck, openChromium, until, withKey } from './lib'
import { asLargeAsShown, barriers } from './look'
import { rich, workbench } from './templates'
import { hasWebKit } from './webkit'

type Say = (m: string) => void

/**
 * How far any dot round the line of the next step is from the dots beside it, while that line has not reached the picture, and how far
 * the line is from its own colour once it is half way up, as a share of how far the photograph beside it is. Safari spreads a line between
 * two rows of dots over both, each with half of its colour. Before its turn there is only the ground: on a phone nothing at all, for the
 * words stand there, and on a wide screen the line between two words. Rounded to the dots of a glass, a hair of the next picture or of
 * the line once showed beneath the picture.
 */
async function roundTheLine(page: Page, story: Locator) {
  const at = (from: number) => story.evaluate(async (l, from) => {
    const next = [...l.children].find((li, i) => i && li.querySelector('.shot'))!, stage = l.querySelector('.stage')!, high = stage.getBoundingClientRect().height
    l.querySelectorAll<HTMLElement>('.said').forEach((s) => { s.style.visibility = 'hidden' })
    scrollTo(0, Math.round(next.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(stage).top) - high - from * (from < 0 ? high : 1))); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const box = stage.querySelector('.media')!.getBoundingClientRect(), top = next.getBoundingClientRect().top
    return top > innerHeight - 10 ? null : { x: Math.ceil(box.left) + 2, y: Math.floor(top) - 4, width: Math.floor(box.width) - 6, height: 10 }
  }, from)
  let most = 0, line = 1, thick = 0
  for (const from of [30, 7]) {
    const clip = await at(from)
    if (!clip) continue
    const { data, info } = await sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer({ resolveWithObject: true }), row = info.width * 3, phone = (await page.evaluate(() => innerWidth)) < 900
    for (let i = 0; i < data.length; i++) most = Math.max(most, Math.abs(data[i] - data[(phone ? 0 : Math.floor(i / row) * row) + (i % 3)]))
  }
  const clip = await at(-0.5), width = page.viewportSize()!.width, { colour, high } = await story.evaluate((l) => { const s = getComputedStyle(innerWidth < 900 ? l.querySelectorAll('.edge')[1] : l.children[1], '::before'); return { colour: s.backgroundColor.match(/[\d.]+/g)!.slice(0, 3).map(Number), high: parseFloat(getComputedStyle(l).getPropertyValue('--line-high')) } })
  if (clip) {
    const { data } = await sharp(await page.screenshot({ clip: { ...clip, x: clip.x + clip.width / 2, width: 1 } })).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    const off = Array.from({ length: data.length / 3 }, (_, i) => Math.max(...colour.map((c, n) => Math.abs(c - data[i * 3 + n]))))
    // One picture of it for whoever reads the report.
    await page.screenshot({ path: `verify-report/screens/told-${page.context().browser()!.browserType().name()}-${width}.png` })
    thick = off.filter((v) => v < 12).length - high
    line = Math.min(...off) / Math.max(1, Math.min(off[0], off.at(-1)!))
  }
  await story.evaluate((l) => l.querySelectorAll<HTMLElement>('.said').forEach((s) => { s.style.visibility = '' }))
  return { most, line, thick }
}

/**
 * Goes the whole way of a story, 24 px at a time, and looks at every line of its words as a reader does. Along all of it there is a
 * line to read of a step whose picture is to be seen. Every line comes free of the picture and of the bars at some moment. And where
 * the words are no more than there is room for, each step stands whole with its picture for a while, before either of them leaves.
 */
async function read(story: Locator, whole: boolean) {
  return story.evaluate(async (list, whole) => {
    const out: string[] = [], steps = [...list.children], picture = list.querySelector('.stage .media')!, top = parseFloat(getComputedStyle(list.querySelector('.stage')!).top), step = 24
    const own = steps.map((_, i) => steps.slice(0, i + 1).map((li) => li.querySelector('.media')).filter(Boolean).at(-1)!)
    const lines = steps.map((li) => { const texts = document.createTreeWalker(li.querySelector('.said')!, NodeFilter.SHOW_TEXT), all: Range[] = []; while (texts.nextNode()) { const r = document.createRange(); r.selectNodeContents(texts.currentNode); all.push(r) } return all })
    const free = steps.map(() => new Set<number>()), count = steps.map(() => 0), now = steps.map(() => 0), longest = steps.map(() => 0)
    let empty = 0, most = 0, where = 0
    for (let y = Math.ceil(list.getBoundingClientRect().top + scrollY - top); ; y += step) {
      scrollTo(0, y); await new Promise((r) => requestAnimationFrame(r))
      if (list.getBoundingClientRect().bottom < 0 || scrollY < y - 1) break
      const box = picture.getBoundingClientRect(), held = box.top > top - 2, bar = document.querySelector('.bar.top')!.getBoundingClientRect().bottom, dock = document.querySelector('.dock')?.getBoundingClientRect(), foot = dock?.height ? dock.top : innerHeight
      const shows = Array.from({ length: 16 }, (_, n) => document.elementFromPoint(box.left + box.width / 2, box.top + ((n + 0.5) * box.height) / 16)?.closest('.media'))
      let some = false
      steps.forEach((li, i) => {
        const said = li.querySelector('.said')!, rects = lines[i].flatMap((r) => [...r.getClientRects()]).filter((b) => b.width > 2)
        const seen = rects.map((b) => b.top >= bar - 1 && b.bottom <= foot + 1 && [b.top + 3, b.bottom - 3].every((at) => said.contains(document.elementFromPoint(b.left + Math.min(b.width / 2, 20), at))))
        count[i] = rects.length; seen.forEach((s, n) => { if (s) free[i].add(n) })
        const parts = shows.filter((m) => m === own[i]).length
        if (seen.includes(true) && parts) some = true
        now[i] = held && parts === 16 && !seen.includes(false) ? now[i] + step : 0; longest[i] = Math.max(longest[i], now[i])
      })
      if (held) { empty = some ? 0 : empty + step; if (empty > most) { most = empty; where = y } }
    }
    if (most > 80) out.push(`for ${most} px of the way, up to ${Math.round(where)}, no words of the step stand by the picture that is to be seen`)
    steps.forEach((_, i) => {
      if (!count[i]) out.push(`step ${i + 1} has no words to read`)
      if (free[i].size < count[i]) out.push(`${count[i] - free[i].size} of the ${count[i]} lines of step ${i + 1} are never to be read whole`)
      if (whole && longest[i] < 160) out.push(`step ${i + 1} and its picture stand whole together for only ${longest[i]} px of the way`)
    })
    return out
  }, whole)
}

/**
 * A story told while scrolling (".steps" in styles.css). Where its photographs have one shape, the picture keeps its place and the
 * words go by. Every step has a line, and on its way over the picture that line uncovers the next one: above it stands the one before,
 * beneath it the new one. Words and picture of a step stand still together for a while, and the last ones leave together. Every picture is there before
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
        // Until its turn a picture lies outside its cut. Where it does not even touch it, Chrome on Android leaves it out, and it comes late.
        scrollTo(0, from - 40); await new Promise((r) => requestAnimationFrame(r))
        for (const li of shown.slice(1)) {
          const cut = li.querySelector('.cut')!, edge = cut.getBoundingClientRect().top + parseFloat(getComputedStyle(cut).clipPath.match(/inset\(([\d.]+)px/)?.[1] ?? 'NaN'), box = li.querySelector('img')!.getBoundingClientRect()
          if (!(box.bottom > edge - 0.1 && box.bottom < edge + 1.1)) out.add(`the picture of step ${steps.indexOf(li) + 1} does not touch its cut before its turn`)
        }
        if (innerWidth >= 900 && steps.some((li, i) => i && getComputedStyle(li, '::before').content === 'none')) out.add('no line stands between the words of two steps')
        for (const a of list.querySelectorAll('.more a')) {
          scrollTo(0, a.getBoundingClientRect().top + scrollY - innerHeight * 0.8); await new Promise((r) => requestAnimationFrame(r))
          const box = a.getBoundingClientRect()
          if (box.height < 44 || !a.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))) out.add('the link of a step cannot be pressed')
        }
        for (const li of shown) {
          li.scrollIntoView(); await new Promise((r) => requestAnimationFrame(r))
          const box = picture.getBoundingClientRect(), words = li.querySelector('.said > div')!.getBoundingClientRect()
          if (li.getBoundingClientRect().top - box.top > 2 || (shown[shown.indexOf(li) + 1]?.getBoundingClientRect().top ?? innerHeight) < box.bottom - 2) out.add(`one is not taken to the place where the picture of step ${steps.indexOf(li) + 1} is whole`)
          if (innerWidth < 900 ? words.top < box.bottom + 10 || words.top > box.bottom + 60 : words.height < box.height && Math.abs(words.top + words.bottom - box.top - box.bottom) > 60) out.add(`the words of step ${steps.indexOf(li) + 1} do not stand by its picture when that is whole`)
        }
        scrollTo(0, to + 90); await new Promise((r) => requestAnimationFrame(r))
        if (Math.abs(picture.getBoundingClientRect().top - top + to + 90 - (list.querySelector('.shot')!.getBoundingClientRect().bottom + scrollY - top - high)) > 2.5) out.add('its picture does not leave with the last words')
        return [...out]
      })
      if (wrong.length) { say(`${name}: ${wrong.slice(0, 4).join('; ')}`); continue }
      const { most, line, thick } = await roundTheLine(page, story)
      if (most > 8) say(`${name}: something of the next picture or of its line shows before the line has reached the picture (${most} of 255 from the ground beside it)`)
      if (thick > 0) say(`${name}: the line on the picture is ${thick} px thicker than it should be`)
      if (line > 0.6) say(`${name}: no line is to be seen where the next picture begins (${Math.round(line * 100)}% as far from its colour as the photograph)`)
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
  // The words in every kind of window, those of the house's usual length and a great many, and with letters twice as large.
  for (const [width, height, twice] of [[360, 560], [360, 640], [390, 699], [390, 844], [412, 900], [600, 960], [768, 1024], [1024, 600], [1024, 768], [1440, 800], [1440, 1000], [390, 699, true], [1440, 800, true]] as [number, number, boolean?][]) {
    await open(width, height)
    if (twice) await page.evaluate(() => { const all = [...document.querySelectorAll<HTMLElement>('body *')], sizes = all.map((e) => parseFloat(getComputedStyle(e).fontSize)); all.forEach((e, i) => { e.style.fontSize = `${sizes[i] * 2}px` }) })
    for (const story of await page.locator('.steps[data-held]').all()) {
      const long = await story.evaluate((l) => Boolean(l.querySelector('[data-long]'))), wrong = await read(story, !long && !twice)
      if (wrong.length) fail(`at ${width}×${height}${twice ? ' with letters twice as large' : ''} “${await story.evaluate((l) => l.closest('section')?.querySelector('h2')?.textContent)}”: ${wrong.slice(0, 4).join('; ')}`)
      if (!long || twice) continue
      // By key to a link beneath a great many words: it is to be seen, not beneath the bar at the foot.
      const links = story.locator('.more a'), n = await links.count()
      await story.locator('[data-zoom]').first().focus(); await page.waitForTimeout(150)
      for (let i = 0; i < n; i++) {
        for (let tries = 0; tries < 3 && !(await links.nth(i).evaluate((a) => a === document.activeElement)); tries++) { await page.keyboard.press('Tab'); await page.waitForTimeout(150) }
        if (!(await links.nth(i).evaluate((a) => { const b = a.getBoundingClientRect(); return a === document.activeElement && [b.top + 3, b.bottom - 3].every((y) => a.contains(document.elementFromPoint(b.left + b.width / 2, y))) }))) fail(`at ${width}×${height} the link beneath the many words of step ${i + 2} is not to be seen when the Tab key has reached it`)
      }
    }
    if (twice) continue
    const moved = await page.evaluate(() => new Promise<number>((done) => { let sum = 0; if (!PerformanceObserver.supportedEntryTypes.includes('layout-shift')) return done(0); new PerformanceObserver((l) => { for (const e of l.getEntries()) sum += (e as PerformanceEntry & { value: number }).value }).observe({ type: 'layout-shift', buffered: true }); setTimeout(() => done(sum), 200) }))
    if (moved > 0.02) fail(`at ${width}×${height} something of the page jumps on the way (${moved.toFixed(3)})`)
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
      // As many words as the handbook advises at most, fewer, and far too many.
      const words = (n: number) => Array.from({ length: n }, (_, i) => 'What is done at this step, in two or three sentences. They take some lines on a phone, as those of the house do.'.split(' ')[i % 24]).join(' ')
      const steps = (many: number[], ...media: (number | null)[]) => media.map((media, i) => ({ title: `Step ${i + 1}`, text: words(many[i % many.length]), media, ...(i === 1 || (i && many[0] > 99) ? { moreLabel: 'What leads on from here', moreLink: '/contact' } : {}) }))
      const page = await post('/api/pages', { title: 'Told while scrolling', slug: 'verify-told', _status: 'published', layout: [
        { blockType: 'richText', body: rich('Words that stand before it. '.repeat(30)) }, { blockType: 'scrollSequence', heading: 'One ring in five stages', steps: steps([55, 30, 12, 55, 55], first, second, null, third, first) },
        { blockType: 'scrollSequence', heading: 'Across the page', text: 'A line beneath the heading, and steps without numbers.', numbered: false, steps: steps([22, 30, 12], lying, wide, null), width: 'wide', tone: 'deep', alignment: 'center' }, { blockType: 'scrollSequence', heading: 'Too many words', steps: steps([140], second, third, first) }, { blockType: 'scrollSequence', heading: 'Two shapes', steps: steps([22], first, lying, null) },
        { blockType: 'scrollSequence', heading: 'Without a picture', steps: steps([22], null, null) }, { blockType: 'richText', body: rich('Words that stand after it. '.repeat(60)) }] })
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
      note('Five steps with one that has no picture, three across the page on a dark ground, three with 140 words each, three of different shapes and two without any, at 320, 390, 820 and 1440 px, by key, through the large view, with less motion and on a phone on its side. The words were read line by line in eleven windows from 360 to 1440 px, and twice with letters twice as large.')
    } finally {
      for (const [collection, id] of made.reverse()) await fetch(`${base}/api/${collection}/${id}`, { method: 'DELETE', headers: auth }).catch(() => {})
    }
  })
}
