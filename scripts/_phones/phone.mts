// @ts-nocheck
/** Two phones with the same hands: Safari in Apple's simulator (touches through WebDriverAgent), and Chrome in Google's emulator (touches through adb). */
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { _android, type BrowserContext, type Page } from '@playwright/test'
import { sleep } from '../verify/lib'

export const OUT = 'phones-report'
mkdirSync(OUT, { recursive: true })
type Fn = (...a: never[]) => unknown
/** A function of this file, as the browser can run it. tsx wraps named functions in a helper that a page does not know. */
const asText = (fn: Fn | string, args: unknown[]) => (typeof fn === 'string' ? `return (${fn})` : `const __name = (f) => f; return (${fn.toString()})(...${JSON.stringify(args)})`)
const run = (cmd: string, args: string[], limit = 60_000) => execFileSync(cmd, args, { encoding: 'utf8', timeout: limit, maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'pipe'] })

export interface Phone {
  kind: 'ios' | 'android'
  name: string
  /** Something of the address bar and the like is only known on the phone: its whole screen as a picture. */
  shot(name: string): Promise<void>
  open(url: string): Promise<void>
  js<T>(fn: Fn | string, ...args: unknown[]): Promise<T>
  /** By finger, at a place of the page as it is seen (px of the page, from the upper left of what the browser shows). */
  tap(x: number, y: number): Promise<void>
  /** Two quick taps at one place. */
  twice(x: number, y: number): Promise<void>
  swipe(x1: number, y1: number, x2: number, y2: number, ms?: number): Promise<void>
  /** Two fingers move apart around a point. */
  pinch(x: number, y: number, from: number, to: number): Promise<void>
  type(text: string): Promise<void>
  /** The way back the phone itself offers: on an iPhone a push from the left edge of the glass (where it begins, how long it takes, how long the finger rests first), on Android its own key. */
  back(how?: { from?: number; ms?: number; rest?: number }): Promise<void>
  /** The button of the browser that leads back. */
  button(): Promise<void>
  /** How far from the upper left corner of the glass the page begins. */
  begins(): number[]
  dark(on: boolean): Promise<void>
  /** Films the glass itself, for so many seconds at most. What it gives back ends the film and keeps it. */
  film(name: string, seconds: number): Promise<() => Promise<void>>
  /** The phone is laid on its side, and back. */
  turn(on: boolean): Promise<void>
  /** Puts away what the phone itself asks, such as whether a password is to be kept. */
  settle(): Promise<void>
  /** Puts the keyboard away. On Android nothing has to be done: the page is not covered by it. */
  away(): Promise<void>
  end(): Promise<void>
}

/** Lays a clear sheet over the page that notes where a finger comes down, and takes it away again. Both run on the phone. */
const lay = () => {
  document.getElementById('_finger')?.remove(); const d = document.createElement('div'); d.id = '_finger'; d.style.cssText = 'position:fixed;inset:0;z-index:2147483647'; window['_at'] = null
  d.addEventListener('touchstart', (e) => { const t = e.touches[0]; window['_at'] = [t.clientX, t.clientY, innerHeight, devicePixelRatio] })
  // The page must not take it for a tap of its own.
  for (const n of ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) d.addEventListener(n, (e) => e.stopPropagation())
  // A window that is open lies over everything else.
  ;([...document.querySelectorAll('dialog[open]')].pop() ?? document.body).append(d)
}
const lift = () => { document.getElementById('_finger')?.remove(); return window['_at'] }

/**
 * Safari as a visitor has it. What is asked of the page goes through Appium, what a finger does straight to the program that
 * Appium lays on the phone (WebDriverAgent): it touches the screen, so the page cannot tell it from a hand. Apple's own way
 * (safaridriver) hangs as soon as a finger pushes a row of pictures.
 */
export async function iphone(first: string): Promise<Phone> {
  const about = JSON.parse(readFileSync('phone.json', 'utf8')) as { name: string; os: string; udid: string }, sim = (...a: string[]) => run('xcrun', ['simctl', ...a], 120_000)
  const asker = (root: string, limit: number) => async (method: string, path: string, body?: unknown, ms = limit) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms), from = Date.now()
    try {
      const r = await fetch(root + path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: c.signal }), v = (await r.json()).value
      if (!r.ok || v?.error) throw new Error(`${r.status} ${JSON.stringify(v).slice(0, 400)}`)
      return v
    } catch (e) { throw new Error(`${method} …${path.slice(-24)} after ${Date.now() - from} ms: ${e.name === 'AbortError' ? 'no answer' : e.message}`) } finally { clearTimeout(t) }
  }
  const ask = asker('http://127.0.0.1:4723', 60_000)
  let started: { sessionId: string; capabilities: Record<string, unknown> } | null = null, last = ''
  for (let i = 0; i < 3 && !started; i++) started = await ask('POST', '/session', { capabilities: { alwaysMatch: { platformName: 'iOS', browserName: 'Safari', 'appium:automationName': 'XCUITest', 'appium:udid': about.udid, 'appium:safariInitialUrl': first, 'appium:connectHardwareKeyboard': false, 'appium:forceSimulatorSoftwareKeyboardPresence': true, 'appium:wdaLaunchTimeout': 600_000, 'appium:wdaConnectionTimeout': 600_000, 'appium:webviewConnectTimeout': 60_000, 'appium:newCommandTimeout': 900, ...(process.env.WDA ? { 'appium:prebuiltWDAPath': process.env.WDA, 'appium:usePreinstalledWDA': true } : {}) }, firstMatch: [{}] } }, 900_000)
    .catch(async (e: Error) => { last = e.message; console.log('no session yet:', last); await sleep(10_000); return null })
  if (!started) throw new Error(`Safari on the phone cannot be guided: ${last}`)
  const on = `/session/${started.sessionId}`, { sessionId } = await (await fetch('http://127.0.0.1:8100/status')).json(), hand = asker(`http://127.0.0.1:8100/session/${sessionId}`, 40_000)
  const js = async (fn: Fn | string, ...args: unknown[]) => ask('POST', `${on}/execute/sync`, { script: asText(fn, args), args: [] }) as Promise<never>
  // Where the page begins on the screen. Safari lays hints and questions of its own over the page, and as long as one of them stands there no finger reaches it.
  let left = 0, above = 0, turned = false
  const to = (x: number, y: number, duration = 0) => ({ type: 'pointerMove', duration, x: Math.round(left + x), y: Math.round(above + y), origin: 'viewport' })
  const DOWN = { type: 'pointerDown', button: 0 }, UP = { type: 'pointerUp', button: 0 }, wait = (duration: number) => ({ type: 'pause', duration })
  const act = (...fingers: unknown[][]) => hand('POST', '/actions', { actions: fingers.map((actions, i) => ({ type: 'pointer', id: `finger${i}`, parameters: { pointerType: 'touch' }, actions })) })
  const press = async (what: string) => { const e = await hand('POST', '/element', { using: 'accessibility id', value: what }, 9000); await hand('POST', `/element/${Object.values(e)[0]}/click`, {}) }
  const measure = async () => {
    const was = [left, above]
    for (let i = 0; i < 6; i++) {
      const { width, height } = await hand('GET', '/window/size')
      left = above = 0
      await js(lay); await act([to(width / 2, height / 2), DOWN, wait(60), UP]); await sleep(450)
      const at = (await js(lift)) as number[] | null
      if (at) { left = width / 2 - at[0]; above = height / 2 - at[1]; if (left !== was[0] || above !== was[1]) console.log('the page begins at', left, above, 'of', width, height, JSON.stringify(at)); return }
      console.log('something lies over the page');
      if (i) await press('Not Now').then(() => console.log('“Not Now” was pressed'), () => {})
      await sleep(900)
    }
    throw new Error('A finger reaches nothing of the page: something lies over it')
  }
  const here = async () => { if (turned) await measure() }
  const covered = () => js(() => visualViewport!.height < innerHeight - 100) as Promise<boolean>
  // Safari's hint for people who are new comes some seconds after the first page. Now and then the browser stops answering right here: then its session is ended, so that a new one can be opened.
  try { await sleep(9000); await measure(); await sleep(1500); await measure() } catch (e) { await Promise.race([ask('DELETE', on, undefined, 20_000).catch(() => {}), sleep(20_000)]); throw e }
  return {
    kind: 'ios', name: `${about.name}, ${about.os}`,
    shot: async (name) => { if (turned) writeFileSync(`${OUT}/${name}.png`, Buffer.from(await hand('GET', '/screenshot'), 'base64')); else sim('io', about.udid, 'screenshot', `${OUT}/${name}.png`) },
    open: async (url) => { await ask('POST', `${on}/url`, { url }); await sleep(500); await measure() },
    js,
    tap: async (x, y) => { await here(); await act([to(x, y), DOWN, wait(60), UP]) },
    twice: async (x, y) => { await here(); await act([to(x, y), DOWN, wait(50), UP, wait(110), DOWN, wait(50), UP]) },
    swipe: async (x1, y1, x2, y2, ms = 250) => { await here(); await act([to(x1, y1), DOWN, wait(20), to(x2, y2, ms), UP]) },
    pinch: async (x, y, from, wide) => { await act([to(x, y - from), DOWN, wait(60), to(x, y - wide, 400), UP], [to(x, y + from), DOWN, wait(60), to(x, y + wide, 400), UP]) },
    type: async (text) => { await hand('POST', '/wda/keys', { value: [...text] }) },
    // From the left edge of the glass, as people do it. Safari has a button for it as well, but nobody uses that.
    back: async ({ from = 2, ms = 220, rest = 20 } = {}) => { const { width, height } = await hand('GET', '/window/size'); await act([to(from - left, height / 2 - above), DOWN, wait(rest), to(width * 0.85 - left, height / 2 - above, ms), UP]) },
    button: async () => { for (const name of ['BackButton', 'Back']) try { return await press(name) } catch { /* the next name */ } const { height } = await hand('GET', '/window/size'); console.log('no button has the name Back, its place is touched'); await act([to(58 - left, height - 58 - above), DOWN, wait(60), UP]) },
    begins: () => [left, above],
    dark: async (is) => { sim('ui', about.udid, 'appearance', is ? 'dark' : 'light') },
    film: async (name) => {
      const c = spawn('xcrun', ['simctl', 'io', about.udid, 'recordVideo', '--codec=h264', '--force', `${OUT}/${name}.mp4`], { stdio: ['ignore', 'pipe', 'pipe'] })
      await new Promise<void>((r) => { c.stderr.on('data', (d) => { if (/started/i.test(String(d))) r() }); setTimeout(r, 6000) }); await sleep(300)
      return async () => { await sleep(300); const ended = new Promise((r) => { c.on('exit', r); setTimeout(r, 15_000) }); c.kill('SIGINT'); await ended }
    },
    turn: async (is) => { await ask('POST', `${on}/orientation`, { orientation: is ? 'LANDSCAPE' : 'PORTRAIT' }); turned = is; await sleep(3000); await measure() },
    settle: async () => { await hand('POST', '/alert/dismiss', {}).then(() => console.log('a question of the phone was put away'), () => {}); await measure() },
    away: async () => { for (const way of [() => hand('POST', '/wda/keyboard/dismiss', {}), () => press('Done'), () => press('selected')]) { if (!(await covered())) return; await way().catch((e: Error) => console.log('the keyboard stays:', e.message.slice(0, 160))); await sleep(1200) } },
    end: async () => { await ask('DELETE', on).catch(() => {}) },
  }
}

/** Whether the phone still answers. The one that is played on a computer breaks down now and then, above all over films. */
export const answers = () => { try { return run('adb', ['get-state'], 15_000).trim() === 'device' } catch { return false } }
export const wake = () => console.log(run('bash', ['scripts/_phones/emulator.sh'], 800_000))

export async function android(ports: number[]): Promise<Phone> {
  const adb = (...a: string[]) => run('adb', a, 120_000)
  for (const p of ports) adb('reverse', `tcp:${p}`, `tcp:${p}`)
  // The keyboard on the screen also appears when the machine has one of its own, and no hints lie over the page.
  for (const s of [['secure', 'show_ime_with_hard_keyboard', '1'], ['global', 'window_animation_scale', '1'], ['secure', 'stylus_handwriting_enabled', '0'], ['system', 'accelerometer_rotation', '0'], ['system', 'user_rotation', '0'], ['system', 'screen_off_timeout', '1800000']]) adb('shell', 'settings', 'put', ...s)
  const version = adb('shell', 'dumpsys', 'package', 'com.android.chrome').match(/versionName=([\d.]+)/)?.[1] ?? 'unknown', release = adb('shell', 'getprop', 'ro.build.version.release').trim(), model = adb('shell', 'getprop', 'ro.product.model').trim()
  const [device] = await _android.devices()
  if (!device) throw new Error('No Android phone answers')
  device.setDefaultTimeout(90_000)
  adb('shell', 'am', 'force-stop', 'com.android.chrome')
  // Otherwise Chrome lays a window of its own over the first page and asks whether it may send messages.
  try { adb('shell', 'pm', 'grant', 'com.android.chrome', 'android.permission.POST_NOTIFICATIONS') } catch (e) { console.log('no permission given:', String(e).slice(0, 200)) }
  const context: BrowserContext = await device.launchBrowser({ args: ['--disable-features=Vulkan,DefaultANGLEVulkan'] })
  const page: Page = context.pages()[0] ?? (await context.newPage())
  page.setDefaultTimeout(60_000)
  page.on('pageerror', (e) => console.log('PAGE ERROR', page.url(), e.message.slice(0, 300)))
  // Where the page begins on the screen: a finger is laid down once and the page says where that was. The lower edge stays when the address bar goes.
  await page.goto('data:text/html,<meta name=viewport content="width=device-width"><body style="height:100vh;margin:0">')
  // Whatever else the browser or the phone lays over a fresh start, and over the admin after signing in.
  const tidy = async () => { for (let i = 0; i < 4; i++) {
    await sleep(1500)
    let seen = ''; try { adb('shell', 'uiautomator', 'dump', '/sdcard/seen.xml'); seen = adb('exec-out', 'cat', '/sdcard/seen.xml') } catch (e) { console.log('the screen cannot be read:', String(e).slice(0, 160)); break }
    const b = seen.match(/text="(?:No thanks|Not now|Got it|Use without an account|Dismiss|Wait|Never)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
    if (!b) break
    console.log('put away:', b[0].slice(0, 40)); adb('shell', 'input', 'tap', String((+b[1] + +b[3]) >> 1), String((+b[2] + +b[4]) >> 1))
  } }
  await tidy()
  const size = adb('shell', 'wm', 'size').match(/(\d+)x(\d+)/)!.slice(1).map(Number)
  let left = 0, foot = 0, dpr = 2.625, turned = false
  const measure = async () => {
    const [w, h] = turned ? [size[1], size[0]] : size
    await page.evaluate(lay); adb('shell', 'input', 'tap', String(Math.round(w / 2)), String(Math.round(h / 2))); await sleep(700)
    const at = (await page.evaluate(lift)) as number[] | null
    if (!at) throw new Error('A finger reaches nothing of the page: something lies over it')
    dpr = at[3]; left = w / 2 / dpr - at[0]; foot = h / 2 / dpr - at[1] + at[2]
    console.log('phone', model, 'Android', release, 'Chrome', version, w, h, 'dpr', dpr, 'the page begins at', left, 'and ends at', foot, JSON.stringify(at))
  }
  await measure()
  // The keyboard makes the part that is seen smaller, not the page, and may push the page up beneath it.
  const px = async (x: number, y: number) => {
    const v = await page.evaluate(() => ({ high: innerHeight, left: visualViewport!.offsetLeft, top: visualViewport!.offsetTop, scale: visualViewport!.scale }))
    return [Math.round((left + (x - v.left) * v.scale) * dpr), Math.round((foot - v.high + (y - v.top) * v.scale) * dpr)].map(String)
  }
  return {
    kind: 'android', name: `${model}, Android ${release}, Chrome ${version}`,
    shot: async (name) => { writeFileSync(`${OUT}/${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6, timeout: 60_000 })) },
    open: async (url) => { await page.goto(url, { waitUntil: 'load' }) },
    js: async (fn, ...args) => page.evaluate(`(() => { ${asText(fn, args)} })()`) as Promise<never>,
    tap: async (x, y) => { adb('shell', 'input', 'tap', ...(await px(x, y))) },
    twice: async (x, y) => { const at = (await px(x, y)).join(' '); adb('shell', `input tap ${at}; input tap ${at}`) },
    swipe: async (x1, y1, x2, y2, ms = 250) => { adb('shell', 'input', 'swipe', ...(await px(x1, y1)), ...(await px(x2, y2)), String(ms)) },
    pinch: async (x, y, from, wide) => {
      const client = await context.newCDPSession(page), points = (d: number) => [{ x, y: y - d, id: 0 }, { x, y: y + d, id: 1 }]
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(from) })
      for (let i = 1; i <= 12; i++) { await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(from + ((wide - from) * i) / 12) }); await sleep(20) }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await client.detach()
    },
    type: async (text) => { adb('shell', 'input', 'text', `'${text.replace(/ /g, '%s')}'`) },
    back: async () => { adb('shell', 'input', 'keyevent', '4') },
    button: async () => { adb('shell', 'input', 'keyevent', '4') },
    // The page ends at a fixed height of the glass; where it begins depends on the address bar: whoever asks takes its height off.
    begins: () => [left, foot],
    dark: async (is) => { adb('shell', 'cmd', 'uimode', 'night', is ? 'yes' : 'no') },
    film: async (name, seconds) => {
      const c = spawn('adb', ['shell', 'screenrecord', '--time-limit', String(seconds), '--bit-rate', '16000000', `/sdcard/${name}.mp4`], { stdio: 'ignore' }), ended = new Promise((r) => { c.on('exit', r); setTimeout(r, seconds * 1000 + 20_000) })
      await sleep(1500)
      return async () => { await ended; await sleep(1500); adb('pull', `/sdcard/${name}.mp4`, `${OUT}/${name}.mp4`) }
    },
    turn: async (is) => { setting('system', 'user_rotation', is ? '1' : '0'); turned = is; await sleep(3000); await measure() },
    settle: tidy,
    away: async () => {},
    end: async () => { await context.close().catch(() => {}); await device.close().catch(() => {}) },
  }
}

/** Only Android: the size of letters that somebody has set for the whole phone, and the phone laid on its side. */
export const setting = (...a: string[]) => run('adb', ['shell', 'settings', 'put', ...a])
