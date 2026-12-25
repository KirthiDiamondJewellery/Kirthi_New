import fs from 'node:fs'
import { check, openChromium, until } from './lib'
import { workbench } from './templates'

/**
 * How films stand on the pages, and what a list makes a phone load. Each of these was wrong once: an upright film was cut
 * to a strip, a silent one could not be stopped, none was named or carried its words, and a list loaded the first
 * photograph of every page it leads to.
 */
export async function filmChecks(base: string, admin: { email: string; password: string }) {
  await check('films', 'Films: whole, named and with their words, and a silent one can be stopped. A list loads its own pictures only', async ({ fail, note }) => {
    const { auth, post, send, upload } = await workbench(base, admin), made: [string, number][] = [], name = 'An upright film of the bench'
    const need = async (collection: string, data: unknown) => { const r = await post('/api/' + collection, data); if (!r.doc) throw new Error(`Could not create one of ${collection}: ${JSON.stringify(r).slice(0, 300)}`); made.push([collection, r.doc.id]) }
    const browser = await openChromium()
    try {
      const still = await upload('film-still.jpg', 220, { alt: 'The bench' }, 1080, 1920)
      const film = await send('/api/media', { name: 'film-upright.webm', type: 'video/webm', bytes: fs.readFileSync('scripts/verify/film.webm') }, { alt: name, poster: still, captions: '1\r\n00:00:00,000 --> 00:00:02,000\r\nThe stone is chosen.\r\n', provenance: 'original', source: 'Verification run', takenOn: '2026-01-01' })
      const photos = [] as number[]
      for (const hue of [30, 150, 270]) photos.push(await upload(`film-list-${hue}.jpg`, hue, { alt: `Test picture ${hue}` }, 1600, 2000))
      await need('pages', { title: 'Films', slug: 'verify-films', layout: [{ blockType: 'film', film }, { blockType: 'film', film, loop: true }], _status: 'published' })
      for (const [i, image] of photos.entries()) await need('pieces', { name: `Film list ${i}`, slug: `verify-film-list-${i}`, images: [{ image, role: 'hero' }], _status: 'published' })
      made.push(['media', film], ...[still, ...photos].map((m): [string, number] => ['media', m]))
      if (!(await until(async () => (await fetch(base + '/verify-films')).status === 200 && (await (await fetch(base + '/shop')).text()).includes('verify-film-list-2'), 20000, 500))) return fail('The page with films did not appear')

      for (const [width, less] of [[390, false], [1280, false], [390, true]] as const) {
        const at = `@${width}${less ? ' with less movement' : ''}`, page = await (await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: less ? 'reduce' : 'no-preference' })).newPage()
        await page.goto(base + '/verify-films', { waitUntil: 'load' })
        const loop = page.locator('.loop'), button = loop.locator('button'), runs = () => loop.locator('video').evaluate((v) => !(v as HTMLVideoElement).paused).catch(() => null)
        for (const v of await page.locator('main video').evaluateAll((all) => all.map((v) => { const b = v.getBoundingClientRect(); return { w: b.width, h: b.height, name: v.getAttribute('aria-label'), words: v.querySelector('track')?.getAttribute('src') } }))) {
          if (Math.abs(v.w / v.h - 1080 / 1920) > 0.01) fail(`${at} an upright film stands in a place of ${Math.round(v.w)} × ${Math.round(v.h)}, which is not its shape`)
          if (v.h > 800) fail(`${at} a film is ${Math.round(v.h)} px tall, taller than the screen`)
          if (v.name !== name) fail(`${at} a film is called “${v.name ?? ''}” for whoever cannot see it`)
          const words = v.words ? await fetch(new URL(v.words, base)) : null
          if (!words?.headers.get('content-type')?.startsWith('text/vtt') || !/^WEBVTT\n[\s\S]*The stone is chosen/.test(await words.text())) fail(`${at} a film comes without the words that are said in it (${words?.status ?? 'none are named'})`)
        }
        if ((await loop.count()) !== 1) { fail(`${at} there is no button beside the silent film`); continue }
        await loop.scrollIntoViewIfNeeded()
        if (less) { await page.waitForTimeout(2000); if (await runs()) fail('A silent film starts by itself on a device that asks for less movement') }
        else if (!(await until(runs, 10000, 200))) fail(`${at} a silent film does not start`)
        const box = await button.boundingBox()
        if (!box || box.height < 44 || box.width < 44) fail(`${at} the button that stops a silent film is ${Math.round(box?.width ?? 0)} × ${Math.round(box?.height ?? 0)} px`)
        await button.click()
        if (!(await until(async () => (await runs()) === less, 5000, 200))) fail(`${at} the button beside a silent film does not ${less ? 'start' : 'stop'} it`)
        if (!less) { await page.evaluate(() => scrollTo(0, 0)); await loop.scrollIntoViewIfNeeded(); await page.waitForTimeout(500); if (await runs()) fail(`${at} a silent film that was stopped runs again when it comes back into sight`) }
        await page.context().close()
      }
      const plain = await (await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } })).newPage()
      await plain.goto(base + '/verify-films')
      if ((await plain.locator('main video[controls]').count()) !== 2 || (await plain.locator('.loop button').isVisible())) fail('Without JavaScript a film cannot be started, or has a button that does nothing')

      const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })).newPage(), came = new Set<string>()
      phone.on('response', (r) => { if (r.url().includes('/_next/image')) came.add(r.url()) })
      await phone.goto(base + '/shop', { waitUntil: 'networkidle' }); await phone.waitForTimeout(1500)
      const own = await phone.evaluate(() => [...document.images].map((i) => i.currentSrc)), others = [...came].filter((url) => !own.includes(url))
      if (!own.some((url) => url.includes('film-list'))) fail('The pieces of this check are not on /shop')
      if (others.length) fail(`/shop makes a phone load ${others.length} pictures that are not on it, first ${others[0]}`)
      note(`An upright film with controls and as a silent loop, at 390 and 1280 px, with less movement and without JavaScript. A phone loads ${came.size} pictures for /shop, and all of them are on it.`)
    } finally {
      await browser.close()
      for (const [collection, id] of made) await fetch(`${base}/api/${collection}/${id}`, { method: 'DELETE', headers: auth }).catch(() => {})
    }
  })
}
