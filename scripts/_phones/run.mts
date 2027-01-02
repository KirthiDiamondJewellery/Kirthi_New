// @ts-nocheck
/**
 * Throwaway. The site is built as the host builds it, filled with test entries only, and used by finger on one simulated phone:
 *   tsx scripts/_phones/run.mts ios "iPhone 17e,iPhone 17"      or      tsx scripts/_phones/run.mts android
 * Pictures of the whole screen and a list of what was wrong go to phones-report/.
 */
import 'dotenv/config'
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import pg from 'pg'
import sharp from 'sharp'
import { storageStandIn } from '../../tests/storageStandIn'
import { runBeside, sleep, startServer, tail } from '../verify/lib'
import { MARKERS } from '../verify/onlyHere'
import { fill, PAGES } from './fill.mts'
import { STRIPS } from './stages.mjs'
import { android, answers, iphone, OUT, setting, wake } from './phone.mts'

const kind = process.argv[2], PORT = 3210, base = `http://localhost:${PORT}`, name = `kirthi_try_${Date.now()}`
const postgres = 'postgres://postgres:postgres@127.0.0.1:5432/postgres', who = { email: 'owner@try.invalid', password: 'try-a-long-phrase-A1' }
const lines = [], faults = [], seen = {}
/** Only these scenes, when somebody names some (SCENES=menu,sheet bash phones.sh …). */
const ONLY = (process.env.SCENES ?? '').split(',').filter(Boolean)
const say = (m) => { console.log(m); lines.push(m); writeFileSync(`${OUT}/log.txt`, lines.join('\n') + '\n') }
const sql = async (s) => { const db = new pg.Client({ connectionString: postgres }); await db.connect(); try { await db.query(s) } finally { await db.end() } }

/** Everything about the page that a picture does not say. Runs on the phone. */
const facts = () => {
  const v = visualViewport, d = document.documentElement, dock = document.querySelector('.dock'), r = dock?.getBoundingClientRect(), s = dock && getComputedStyle(dock), a = document.activeElement, ar = a?.getBoundingClientRect()
  // What can be seen of a picture: its place, cut by everything around it that cuts. The next ones of a swiped row lie beneath the words beside it and are fetched only when somebody pushes the row.
  const shows = (i) => { let { left, right, top, bottom } = i.getBoundingClientRect(); for (let p = i.parentElement; p; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible' && p !== document.body && p !== d) { const b = p.getBoundingClientRect(); left = Math.max(left, b.left); right = Math.min(right, b.right); top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom) } return Math.min(right, innerWidth) - Math.max(left, 0) > 6 && Math.min(bottom, innerHeight) - Math.max(top, 0) > 1 }
  return {
    path: location.pathname, inner: [innerWidth, innerHeight], view: [Math.round(v.width), Math.round(v.height), +v.scale.toFixed(3), Math.round(v.pageTop - scrollY)], page: [d.scrollWidth, d.scrollHeight], y: Math.round(scrollY),
    dock: r && s.visibility === 'visible' && r.height ? [Math.round(r.top), Math.round(r.bottom), s.paddingBottom] : null,
    blank: [...document.images].filter((i) => !(i.complete && i.naturalWidth) && shows(i)).length,
    ring: !!a && a !== document.body && !a.matches('input, select, textarea') && getComputedStyle(a).outlineStyle !== 'none',
    open: [...document.querySelectorAll('dialog[open]')].map((x) => x.id).join(','),
    at: a ? `${a.tagName.toLowerCase()}${a.getAttribute('name') ? `[${a.getAttribute('name')}]` : a.className ? '.' + String(a.className).split(' ')[0] : ''}` : '', atBox: ar && [Math.round(ar.top), Math.round(ar.bottom)],
  }
}
/** The page notes which touches reach it, so that a fault can say what the finger met. Runs on the phone. */
const watch = () => {
  if (window['_t']) return
  const t = (window['_t'] = []), from = performance.now()
  for (const n of ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'click', 'dblclick']) addEventListener(n, (e) => { const p = e.changedTouches?.[0] ?? e, el = e.target; t.push(`${n} ${Math.round(p.clientX)},${Math.round(p.clientY)} ${el.id || el.name || String(el.className || el.tagName).split(' ')[0]} ${Math.round(performance.now() - from)}`); if (t.length > 60) t.shift() }, true)
}
/** The middle of something, brought into sight first when it is not. Runs on the phone. */
const middle = (sel, n = 0) => {
  const el = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')[n]
  if (!el) return null
  let r = el.getBoundingClientRect()
  // Only what a finger would not meet there is brought into sight: nothing in the head, the bar at the foot or a window has to be.
  const v = visualViewport, from = v.pageTop - scrollY, y = r.top + r.height / 2, there = y > from + 4 && y < from + v.height - 4 ? document.elementFromPoint(r.left + r.width / 2, y) : null
  if (!there || !(there === el || el.contains(there))) { el.scrollIntoView({ block: 'center', behavior: 'instant' }); r = el.getBoundingClientRect() }
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, left: r.left, top: r.top }
}

async function use(phone, again) {
  let count = 0
  const shot = async (n) => {
    const file = `${String(++count).padStart(3, '0')}-${n}`
    await phone.shot(file)
    await sharp(`${OUT}/${file}.png`).resize({ width: 640 }).jpeg({ quality: 80 }).toFile(`${OUT}/${file}.jpg`)
    rmSync(`${OUT}/${file}.png`)
  }
  /** Beneath its own bar at the foot Safari goes on with a colour that it has found at that edge of the page: under a dark window it has to be dark. */
  const goesOn = async (n, want, fault) => {
    if (phone.kind !== 'ios') return
    const file = `${OUT}/${String(count).padStart(3, '0')}-${n}.jpg`, { height } = await sharp(file).metadata(), at = [...(await sharp(file).extract({ left: 6, top: Math.round(height * 0.985), width: 6, height: 6 }).removeAlpha().resize(1, 1).raw().toBuffer())]
    say(`   beneath Safari's bar: ${at}`)
    if (at.some((v, i) => Math.abs(v - want[i]) > 16)) fault(`${n}: beneath Safari's bar the colour is ${at} and not ${want}`)
  }
  const scene = async (n, fn) => {
    if (ONLY.length && !ONLY.includes(n)) return
    const from = Date.now(), had = faults.length, fault = (m) => { faults.push(`${n}: ${m}`); say(`   FAULT ${n}: ${m}`) }
    if (phone.kind === 'android' && !answers()) { say('   the phone has broken down and is woken again'); phone = await again(true) }
    else if (!(await Promise.race([phone.js(() => 1).then(() => true, () => false), sleep(12_000).then(() => false)]))) { say('   the browser no longer answers and is opened again'); phone = await again(false) }
    // Now and then what touches the simulated screen no longer answers, which has nothing to do with the page. Then the scene is played once more.
    for (let go = 1; ; go++) try { await fn(fault); break } catch (e) {
      const why = String(e?.stack ?? e)
      if (go === 1 && phone.kind === 'ios' && /no answer/.test(why)) { say(`   the tool hangs (${why.slice(0, 120)}): the browser is opened again, and “${n}” played once more`); faults.length = had; phone = await again(false); continue }
      fault(`the scene stopped: ${why.slice(0, 700)}`); await shot(`stopped-${n}`).catch(() => {}); break
    }
    if (faults.length > had) say(`   the last touches that reached the page: ${JSON.stringify(await Promise.race([phone.js(() => (window['_t'] ?? []).filter((x) => !/_finger/.test(x)).slice(-16)).catch(() => 'it does not say'), sleep(8000)]))}`)
    say(`${faults.length > had ? 'x' : 'ok'} ${n} (${Math.round((Date.now() - from) / 1000)}s)`)
  }
  const now = () => phone.js(facts), find = async (sel, n = 0) => { const m = await phone.js(middle, sel, n); if (!m) throw new Error(`nothing to see of ${sel}`); await sleep(250); return m }
  const touch = async (sel, n = 0) => { const m = await find(sel, n); await phone.tap(m.x, m.y); return m }
  /** Until the pictures in sight have come, and the phone has had time to draw them: it is played on a slow computer. */
  const drawn = async () => { for (let i = 0; i < 40 && (await now()).blank; i++) await sleep(500); await sleep(phone.kind === 'android' ? 1800 : 900) }
  const go = async (path, rest = 700) => { await phone.open(base + path); await phone.js(watch); await sleep(rest); await drawn() }
  /** Asks the page again and again until it says yes, for as long as somebody would wait. */
  const until = async (fn, limit = 12_000) => { const from = Date.now(); let v; while (!(v = await phone.js(fn)) && Date.now() - from < limit) await sleep(500); return v }
  const flat = (f, fault, where) => {
    if (f.page[0] > f.inner[0] + 1) fault(`${where}: the page is ${f.page[0]} px wide on a screen of ${f.inner[0]}`)
    if (f.view[2] !== 1) fault(`${where}: the browser has enlarged the page to ${f.view[2]}`)
    if (f.dock && Math.abs(f.dock[1] - (f.view[1] + f.view[3])) > 1.5) fault(`${where}: the bar at the foot ends at ${f.dock[1]}, what is seen of the page at ${f.view[1] + f.view[3]}`)
    if (f.blank) fault(`${where}: ${f.blank} picture(s) in sight have not come`)
    if (f.ring) fault(`${where}: nobody has pressed a key, and the ring of the keyboard lies round ${f.at}`)
  }
  /** Whether the page has changed, within some seconds. */
  const left = async (from, limit = 4000) => { const start = Date.now(); while (Date.now() - start < limit) { await sleep(400); if ((await phone.js(() => location.pathname)) !== from) return true } return false }
  /** Back to the page before: on Android with the key of the phone, on the iPhone with the button of the browser. A push from the edge of the glass, as people do it, leads nowhere on a simulated iPhone, not even between two pages of plain words (scene “edge”, 26 December). */
  const back = async () => {
    const from = (await now()).path
    await (phone.kind === 'ios' ? phone.button() : phone.back()); if (await left(from)) return sleep(1000)
    say('   nothing leads back')
  }
  /** With the keyboard up an iPhone shows a strip of the page beneath the edge of the screen, behind its own bar. It has to go on there in the colour of the sheet. */
  const strip = async (n, want, fault) => {
    if (phone.kind !== 'ios') return
    const v = await phone.js(() => ({ edge: innerHeight - (visualViewport.pageTop - scrollY), seen: visualViewport.height, y: scrollY, top: visualViewport.pageTop, off: visualViewport.offsetTop, beneath: (() => { const r = document.querySelector('.beneath')?.getBoundingClientRect(); return r && [Math.round(r.top), Math.round(r.bottom)] })() })), file = `${OUT}/${String(count).padStart(3, '0')}-${n}.jpg`
    say(`   ${n}: ${JSON.stringify(v)}`)
    // Safari's bar over the keyboard is of glass: the page can be seen behind it for another 90 px, and that is where the edge lies. So the whole height from there to the keyboard is looked at, close to the left edge of the glass, wherever the edge itself may be.
    const { width } = await sharp(file).metadata(), per = width / (await now()).inner[0], from = Math.round((phone.begins()[1] + v.seen - 20) * per), high = Math.round(108 * per)
    const rows = await sharp(file).extract({ left: 6, top: from, width: 8, height: high }).removeAlpha().resize(1, high, { fit: 'fill' }).raw().toBuffer(), off = []
    for (let i = 0; i < high; i++) off.push(Math.max(...want.map((c, k) => Math.abs(rows[i * 3 + k] - c))))
    const worst = off.indexOf(Math.max(...off))
    say(`   between the sheet and the keyboard: at most ${off[worst]} beside its colour, ${Math.round(worst / per)} px down; the edge of the screen lies ${Math.round(v.edge - v.seen + 20)} px down`)
    if (off[worst] > 20) fault(`${n}: between the sheet and the keyboard the colour is ${[...rows.subarray(worst * 3, worst * 3 + 3)]} and not ${want}`)
  }

  await scene('first', async () => { await go('/'); seen.first = await now(); say(JSON.stringify(seen.first)); await shot('first') })

  // Every kind of page: at the top, moved by a finger, and at its end.
  const FILMS = ['methodology', 'blocks'], look = ([n, path]) => scene(`page-${n}`, async (fault) => {
    await go(path)
    const a = await now(); flat(a, fault, 'at the top'); await shot(`${n}-1-top`)
    const [w, h] = a.inner
    for (let i = 0; i < 2; i++) { await phone.swipe(w * 0.9, h * 0.75, w * 0.9, h * 0.25, 200); await sleep(700) }
    await drawn(); const b = await now(); flat(b, fault, 'on the way'); await shot(`${n}-2-way`)
    if (b.y <= a.y && a.page[1] > h + 60) fault('a finger does not move the page')
    await phone.js(() => { scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }) }); await drawn()
    const c = await now(); flat(c, fault, 'at the end'); await shot(`${n}-3-end`)
    const last = await phone.js(() => { const all = [...document.querySelectorAll('footer *')].filter((e) => !e.children.length && e.textContent.trim() && e.getClientRects().length); return all.length ? Math.round(Math.max(...all.map((e) => e.getBoundingClientRect().bottom))) : 0 })
    if (c.dock && last > c.dock[0]) fault(`the last words of the page end at ${last}, beneath the bar that begins at ${c.dock[0]}`)
    seen[n] = [a, b, c]
  })
  for (const p of PAGES) if (!FILMS.includes(p[0])) await look(p)

  await scene('menu', async (fault) => {
    await go('/shop'); await phone.js(() => { scrollTo(0, 200) }); await sleep(400)
    const before = await now()
    await touch('header [data-open="menu"]'); await sleep(900)
    let f = await now(); if (f.open !== 'menu') fault(`a tap on “Menu” leaves this open: “${f.open}”`)
    if (f.ring) fault(`after a tap on “Menu” the ring of the keyboard lies round ${f.at}`)
    await shot('menu'); await goesOn('menu', [24, 34, 43], fault)
    await phone.swipe(f.inner[0] / 2, f.inner[1] * 0.7, f.inner[0] / 2, f.inner[1] * 0.2); await sleep(700)
    f = await now(); if (f.y !== before.y) fault(`the page beneath the menu moves with the finger, from ${before.y} to ${f.y}`)
    await touch('#menu a[href="/journal"]'); await sleep(2500); await drawn()
    f = await now(); flat(f, fault, 'after a choice'); if (f.path !== '/journal' || f.open) fault(`after a choice in the menu: ${JSON.stringify(f)}`)
    if (f.y > 5) fault(`the chosen page does not begin at its top, but at ${f.y}`)
    await shot('menu-chosen')
    await back()
    f = await now(); flat(f, fault, 'on the way back'); if (f.path !== '/shop') fault(`the way back leads to ${f.path}`)
    if (Math.abs(f.y - before.y) > 40) fault(`on the way back the page stands at ${f.y} instead of ${before.y}`)
    // Twice, as people do who double-click everything.
    const m = await find('header [data-open="menu"]'); await phone.twice(m.x, m.y); await sleep(1200)
    if ((await now()).open !== 'menu') fault('a double tap on “Menu” leaves it shut')
    const c = await find('#menu [data-close]'); await phone.twice(c.x, c.y); await sleep(1200)
    if ((await now()).open) fault('a double tap on “Close” leaves the menu open')
  })

  // Whether a push from the edge of the glass leads back at all on a phone that is played on a computer, and whether the site has a hand in it: between two pages of plain words, and between two pages of the site. Played only when asked for by name: on 26 December none of the eight led back.
  if (phone.kind === 'ios' && ONLY.includes('edge')) await scene('edge', async () => {
    for (const [what, one, two] of [['two pages of plain words', '/robots.txt', '/health'], ['two pages of the site', '/shop', '/journal']]) for (const how of [{ from: 2, ms: 220 }, { from: 0, ms: 220 }, { from: 0, ms: 700 }, { from: 1, ms: 500, rest: 150 }]) {
      await phone.open(base + one); await sleep(600); await phone.open(base + two); await sleep(900)
      await phone.back(how); say(`   ${what}, ${JSON.stringify(how)}: ${(await left(two)) ? 'back' : 'not back'}`)
    }
    await phone.open(base + '/robots.txt'); await phone.open(base + '/health'); await phone.button(); say(`   two pages of plain words, with the button of the browser: ${(await left('/health')) ? 'back' : 'not back'}`)
  })

  // A list is left far down, and somebody comes back to it: at once, and after the phone has thrown the page in between away and loaded it anew.
  await scene('left', async (fault) => {
    for (const [list, to] of [['/shop', '/shop/piece-1'], ['/journal', '/journal/article-1']]) for (const anew of [false, true]) {
      const what = `${list}, ${anew ? 'the page in between loaded anew' : 'at once'}`
      await go(list); let y = 0
      // The simulated phone is slow: the page may still be the one before.
      for (let i = 0; i < 5 && y < 300; i++) { await phone.js((to) => { document.querySelector(`main a[href="${to}"]`)?.scrollIntoView({ block: 'center', behavior: 'instant' }) }, to); await sleep(700); await drawn(); y = (await now()).y }
      if (y < 300) { const f = await now(); fault(`${what}: ${to} stands only ${y} px down in ${f.path}, so this says nothing`); continue }
      await touch(`main a[href="${to}"]`)
      if (!(await left(list, 12_000))) { fault(`${what}: a tap on ${to} leads nowhere`); continue }
      await sleep(1500)
      if (anew) { await phone.js(() => { setTimeout(() => location.reload(), 50) }); await sleep(3500); await phone.js(watch) }
      await back(); await drawn()
      const f = await now(); say(`   ${what}: left ${y} px down, back at ${f.y} px of ${f.path}`)
      if (f.path !== list) fault(`${what}: the way back leads to ${f.path}`)
      else if (Math.abs(f.y - y) > 3) fault(`${what}: left ${y} px down, and on the way back the page stands ${f.y} px down`)
      if (anew) await shot(`left-${list.slice(1)}`)
    }
  })

  {
    // The page is kept busy, 400 ms at a time with 15 ms between, as while it is still loading. Which listeners make Safari wait for the page before it lets a push move the row?
    const { createServer } = await import('node:http')
    const plain = createServer(async (q, a) => { try {
      const r = await fetch(base + q.url), type = r.headers.get('content-type') ?? ''
      if (type.includes('text/html')) { const t = (await r.text()).replace(/<script\b[\s\S]*?<\/script>/g, '').replace(/<link[^>]+as="script"[^>]*>/g, '').replaceAll(base, ''); a.writeHead(200, { 'content-type': type }); return a.end(t) }
      a.writeHead(r.status, { 'content-type': type, 'cache-control': 'public, max-age=600' }); a.end(Buffer.from(await r.arrayBuffer()))
    } catch { a.writeHead(502); a.end() } }); plain.on('error', (e) => say(`   the plain server: ${e.message}`)); plain.listen(3299)
    const PLAIN = 'http://localhost:3299', at = () => phone.js(() => { const t = document.querySelector('.gallery-track'); return Math.round((t.scrollLeft / t.clientWidth) * 100) / 100 })
    const off = (...names) => names.map((n) => [n, false]), on = (...names) => names.map((n) => [n, true])
    const POINTER = off('pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerover', 'pointerout'), TOUCH = [...on('touchstart', 'touchmove', 'wheel'), ...off('touchend', 'touchcancel')], MOUSE = off('mousedown', 'mousemove', 'mouseup', 'mouseover', 'mouseout', 'click', 'dblclick')
    const WAYS = [
      ['plain page, no listener', PLAIN, []], ['page as it is', base, null], ['plain page, all that React listens to', PLAIN, [...POINTER, ...TOUCH, ...MOUSE]],
      ['page as it is, touch-action on the row', base, null, 'pan-x pan-y pinch-zoom'], ['plain page, all of React, touch-action on the row', PLAIN, [...POINTER, ...TOUCH, ...MOUSE], 'pan-x pan-y pinch-zoom'],
      ['plain page, pointer events only', PLAIN, POINTER], ['plain page, touch events only', PLAIN, TOUCH], ['plain page, mouse events only', PLAIN, MOUSE],
      ['plain page, all of React but passive', PLAIN, [...POINTER, ...TOUCH, ...MOUSE].map(([n]) => [n, true])], ['plain page, touchend alone', PLAIN, off('touchend')], ['plain page, pointerdown alone', PLAIN, off('pointerdown')],
    ], all = {}
    for (const [what, from, list, action] of WAYS) await scene('gallery', async () => {
      const c = { pushes: 0, nothing: 0, marks: '' }; all[what] = c
      await phone.open(from + '/shop/full'); await sleep(700); await drawn(); await sleep(1500)
      if (list?.length) await phone.js((l) => { for (const capture of [true, false]) for (const [n, passive] of l) document.addEventListener(n, () => {}, { passive, capture }) }, list)
      if (action) await phone.js((v) => { document.querySelector('.gallery-track').style.touchAction = v; for (const i of document.querySelectorAll('.gallery-track *')) i.style.touchAction = v }, action)
      const g = await find('.gallery-track'), y = Math.min(g.y, 420), x = [g.left + g.w * 0.85, g.left + g.w * 0.15]
      await phone.js(() => { window['_stop'] = false; const f = () => { if (window['_stop']) return; const t = performance.now(); while (performance.now() - t < 400); setTimeout(f, 15) }; setTimeout(f, 50) })
      for (let i = 0; i < 16; i++) {
        const go = Math.floor(i / 4) % 2 === 0, was = await at(); await phone.swipe(x[go ? 0 : 1], y, x[go ? 1 : 0], y, 180); await sleep(1300)
        const is = await at(), edge = (go && was >= 3.95) || (!go && was <= 0.05)
        if (edge) { c.marks += 'e'; continue }
        c.pushes++; if (Math.abs(is - was) < 0.05) { c.nothing++; c.marks += '0' } else c.marks += Math.abs(Math.abs(is - was) - 1) < 0.05 ? '1' : '?'
      }
      await phone.js(() => { window['_stop'] = true })
      say(`   busy, ${what}: ${c.nothing} of ${c.pushes} pushes did nothing (${c.marks})`)
    })
    plain.close()
  }

  await scene('viewer', async (fault) => {
    await go('/shop/full')
    const zoom = () => phone.js(() => document.querySelector('.viewer-zoom')?.textContent), counted = () => phone.js(() => document.querySelector('.viewer-count')?.textContent)
    await touch('.gallery [data-zoom]'); await sleep(1300)
    let f = await now(); if (f.open !== 'viewer') return fault(`a tap on the photograph leaves this open: “${f.open}”`)
    if (f.ring) fault(`after a tap on the photograph the ring of the keyboard lies round ${f.at}`)
    await shot('viewer'); await goesOn('viewer', [24, 34, 43], fault)
    const [w, h] = f.inner
    await phone.twice(w / 2, h / 2); await sleep(900)
    if ((await zoom()) === '100%') fault('a double tap does not come nearer')
    await shot('viewer-near')
    await phone.twice(w / 2, h / 2); await sleep(900)
    if ((await zoom()) !== '100%') fault(`a second double tap does not show the whole picture again, but ${await zoom()}`)
    try { await phone.pinch(w / 2, h / 2, 40, 150); await sleep(700); if ((await zoom()) === '100%') fault('two fingers do not come nearer'); await shot('viewer-pinched') } catch (e) { say(`   two fingers cannot be tried here: ${String(e).slice(0, 200)}`) }
    f = await now(); if (f.view[2] !== 1) fault(`two fingers enlarge the whole page to ${f.view[2]}`)
    if ((await zoom()) !== '100%') { await phone.twice(w / 2, h / 2); await sleep(900) }
    await phone.swipe(w * 0.8, h / 2, w * 0.2, h / 2, 200); await sleep(1000)
    if (!/^2 /.test(await counted())) fault(`after a push with the finger the viewer says “${await counted()}”`)
    await touch('#viewer [data-close]'); await sleep(900)
    f = await now(); if (f.open) fault('“Close” does not close the viewer'); flat(f, fault, 'after the viewer')
  })

  await scene('slider', async (fault) => {
    await go('/bespoke')
    const m = await find('.compare'), split = () => phone.js(() => document.querySelector('.compare').style.getPropertyValue('--split') || getComputedStyle(document.querySelector('.compare')).getPropertyValue('--split'))
    await shot('slider-before'); const first = await split()
    await phone.swipe(m.x, m.y, m.left + m.w * 0.2, m.y, 500); await sleep(600)
    const then = await split(); if (first === then) fault(`the slider stays at ${first}`)
    await shot('slider-after')
    const y = (await now()).y; await phone.swipe(m.left + m.w * 0.8, m.y + 60, m.left + m.w * 0.8, m.y - 160, 200); await sleep(800)
    if ((await now()).y <= y) fault('a finger that begins on the slider does not move the page up')
  })

  // The picture keeps its place while the words go by, and the line between two steps uncovers the next one: in what the page says, and on the glass.
  await scene('told', async (fault) => {
    await go('/told')
    if (!(await phone.js(() => Boolean(document.querySelector('.steps[data-held]'))))) return say('   no story is told while scrolling on this site')
    const state = () => phone.js(() => {
      const l = document.querySelector('.steps[data-held]'), p = l.querySelector('.stage .media').getBoundingClientRect(), shots = l.querySelector('.shot').getBoundingClientRect(), at = parseFloat(getComputedStyle(l.querySelector('.stage')).top), steps = [...l.children], first = l.getBoundingClientRect().top
      const heights = [p.top + 8, p.top + p.height / 2, p.bottom - 8], lines = steps.slice(1).map((li) => li.getBoundingClientRect().top)
      return {
        y: Math.round(scrollY), top: Math.round(p.top * 10) / 10, at, left: p.left, wide: p.width, high: Math.round(p.height * 10) / 10, lines: lines.map(Math.round), holds: first <= at && shots.bottom >= at + p.height,
        want: heights.map((y) => (lines.some((line) => Math.abs(line - y) < 6) ? 0 : lines.filter((line) => line < y).length + 1)), seen: heights.map((y) => { const m = document.elementFromPoint(p.left + p.width / 2, y)?.closest('.media'); return steps.findIndex((li) => li.contains(m)) + 1 }), heights,
        there: [...l.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth).length, h: innerHeight,
        words: (() => { const foot = document.querySelector('.dock')?.getBoundingClientRect().top || innerHeight; let n = 0; for (let y = p.bottom + 6; y < foot - 4; y += 6) if ([p.left + 30, p.left + 90].some((x) => document.elementFromPoint(x, y)?.closest('.said h3, .said p'))) n++; return n })(),
      }
    })
    const read = async (n) => {
      const s = await state(), file = `${String(count + 1).padStart(3, '0')}-told-${n}`; await shot(`told-${n}`)
      const pic = sharp(`${OUT}/${file}.jpg`), { width } = await pic.metadata(), per = width / (await now()).inner[0], [x0, edge] = phone.begins(), y0 = phone.kind === 'android' ? edge - s.h : edge
      const glass = await Promise.all(s.heights.map(async (y) => { if (y < 62 || y > s.h - 4) return 0; const c = [...(await sharp(`${OUT}/${file}.jpg`).extract({ left: Math.round((x0 + s.left + s.wide * 0.03) * per), top: Math.round((y0 + y) * per), width: 4, height: 3 }).removeAlpha().resize(1, 1).raw().toBuffer())]; const off = STRIPS.map((k) => Math.max(...k.map((v, i) => Math.abs(v - c[i])))); return Math.min(...off) < 60 ? off.indexOf(Math.min(...off)) + 1 : `rgb ${c}` }))
      say(`   ${n}: ${JSON.stringify({ ...s, heights: undefined, glass })}`)
      if (s.holds && Math.abs(s.top - s.at) > 1.5) fault(`${n}: the picture stands at ${s.top} and not at ${s.at}`)
      if (s.holds && s.words < 3) fault(`${n}: no words stand beneath the picture`)
      if (s.there < 5 && s.lines[0] < s.h) fault(`${n}: only ${s.there} of five pictures have come`)
      s.want.forEach((want, i) => { if (want && s.holds && s.seen[i] !== want) fault(`${n}: at ${Math.round(s.heights[i])} px the page shows picture ${s.seen[i]} and not ${want}`); if (want && s.holds && glass[i] && glass[i] !== want) fault(`${n}: at ${Math.round(s.heights[i])} px the glass shows ${glass[i]} and not picture ${want}`) })
      return s
    }
    const [w, h] = (await now()).inner, filmed = ONLY.includes('told') ? await phone.film('told', 60).catch((e) => { say(`   no film: ${String(e).slice(0, 160)}`); return null }) : null
    let held = 0
    // Slowly, as somebody who reads, until the story has gone by.
    for (let i = 1; i <= 20; i++) { await phone.swipe(w * 0.6, h * 0.7, w * 0.6, h * 0.7 - 230, 600); await sleep(1100); const s = await read(`push-${i}`); held += s.holds ? 1 : 0; if (s.lines.at(-1) < -80) break }
    if (held < 5) fault(`the picture kept its place for ${held} pushes only`)
    // And quickly, back to its beginning and down again.
    for (let i = 0; i < 4 && (await now()).y > 900; i++) { await phone.swipe(w * 0.6, h * 0.35, w * 0.6, h * 0.85, 110); await sleep(900) }
    await sleep(1200); await read('back')
    for (let i = 0; i < 3; i++) { await phone.swipe(w * 0.6, h * 0.8, w * 0.6, h * 0.3, 110); await sleep(350) }
    await sleep(1500); await read('down')
    if (filmed) await filmed().catch((e) => say(`   the film was lost: ${String(e).slice(0, 160)}`))
    // A tap on the picture opens the one that is to be seen, and the page still stands there afterwards.
    await phone.js(() => document.querySelector('.steps[data-held]').children[2].scrollIntoView()); await sleep(900)
    const third = await read('third'); await phone.tap(w / 2, third.top + third.high * 0.6); await sleep(1300)
    const f = await now(), shown = await phone.js(() => document.querySelector('.viewer-count')?.textContent); if (f.open !== 'viewer' || !/^3 /.test(shown ?? '')) fault(`a tap on the third picture opens “${f.open}” at “${shown}”`)
    await shot('told-viewer'); await touch('#viewer [data-close]'); await sleep(900); const after = await read('after-viewer'); if (Math.abs(after.y - third.y) > 2) fault(`after the large view the page stands at ${after.y} and not at ${third.y}`)
  })

  await scene('sheet', async (fault) => {
    await go('/shop/full')
    await touch('main [data-open="enquire"]'); await sleep(1300)
    let f = await now(); if (f.open !== 'enquire') return fault(`a tap on “Enquire about this piece” leaves this open: “${f.open}”`)
    if (f.ring) fault(`after a tap on “Enquire about this piece” the ring of the keyboard lies round ${f.at}`)
    const y = f.y; await shot('sheet'); await goesOn('sheet', [228, 234, 236], fault)
    // The window that holds the sheet is never pushed up itself, the grip can be seen, and the sheet ends where the screen ends.
    const stands = async (what) => {
      const s = await phone.js(() => { const d = document.getElementById('enquire'), [p, g] = ['.panel', '.sheet-grip'].map((x) => d.querySelector(x).getBoundingClientRect()); return { pushed: Math.round(d.scrollTop), panel: [Math.round(p.top), Math.round(p.bottom)], grip: [Math.round(g.top), Math.round(g.bottom)], high: innerHeight } }); say(`   ${what}: ${JSON.stringify(s)}`)
      if (s.pushed) fault(`${what}: the window of the sheet has been pushed up by ${s.pushed}`); if (s.grip[0] < 0) fault(`${what}: the grip stands at ${s.grip[0]}, above the screen`); if (Math.abs(s.panel[1] - s.high) > 1.5) fault(`${what}: the sheet ends at ${s.panel[1]}, the screen at ${s.high}`)
    }
    const close = async (what) => { const grip = await find('#enquire .sheet-grip'); await phone.swipe(grip.x, grip.y, grip.x, Math.min(grip.y + 420, f.inner[1] - 10), 220); await sleep(1500); const g = await now(); if (g.open) fault(`${what}: pushed down with the finger, the sheet stays open`); if (Math.abs(g.y - y) > 3) fault(`${what}: after the sheet the page stands at ${g.y} instead of ${y}`); return g }
    await stands('just opened')
    // Pushed away while the keyboard is still up, and opened again.
    await touch('#enquire [name="name"]'); await sleep(1800); await shot('sheet-pushed-with-keyboard'); if (!(await close('with the keyboard up')).open) { await touch('main [data-open="enquire"]'); await sleep(1500); await stands('opened again') }
    const inSight = async (what) => { const f = await now(), [top, bottom] = f.atBox ?? [0, 0]; if (f.view[2] !== 1) fault(`${what}: the browser has enlarged the page to ${f.view[2]}`); if (top < f.view[3] - 1 || bottom > f.view[3] + f.view[1] + 1) fault(`${what}: ${f.at} stands from ${top} to ${bottom}, what is seen reaches from ${f.view[3]} to ${f.view[3] + f.view[1]}`); return f }
    const field = (n) => `#enquire [name="${n}"]`
    await touch(field('name')); await sleep(1500); f = await inSight('with the keyboard up'); say(`   with the keyboard ${JSON.stringify(f)}`); await shot('sheet-keyboard')
    await phone.type('Test Visitor'); await sleep(500)
    await touch(field('phone')); await sleep(1200); await inSight('at the number'); await phone.type('12'); await sleep(400); await shot('sheet-number')
    await touch(field('message')); await sleep(1200); await inSight('at the message'); await phone.type('A ring for my sister'); await sleep(400); await shot('sheet-message'); await strip('sheet-message', [228, 234, 236], fault)
    await phone.away(); await stands('with everything typed'); await touch('#enquire [type="submit"]'); await until(() => Boolean(document.querySelector('#enquire [aria-invalid="true"]'))); await sleep(900)
    const wrong = await phone.js(() => ({ marked: [...document.querySelectorAll('#enquire [aria-invalid="true"]')].map((e) => e.name), said: document.querySelector('#enquire .wrong:not(:empty)')?.textContent })); say(`   wrong ${JSON.stringify(wrong)}`)
    if (!wrong.marked.includes('phone')) fault(`a number of two figures is not marked: ${JSON.stringify(wrong)}`); else await inSight('after what is wrong was marked')
    await shot('sheet-wrong')
    const typed = await phone.js(() => Object.fromEntries([...document.querySelectorAll('#enquire :is(input,textarea)')].filter((e) => e.offsetParent).map((e) => [e.name, e.value]))); say(`   typed ${JSON.stringify(typed)}`)
    if (typed.name !== 'Test Visitor' || typed.message !== 'A ring for my sister') fault(`what was typed is not there: ${JSON.stringify(typed)}`)
    await touch(field('phone')); await sleep(800); await phone.js(() => { const e = document.querySelector('#enquire [name="phone"]'); e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })) }); await phone.type('9847055670'); await sleep(400)
    await phone.away(); await touch('#enquire [type="submit"]')
    if (!(await until(() => [...document.querySelectorAll('#enquire .sent')].some((e) => e.offsetParent)))) fault('a good request is not thanked for')
    await sleep(900); await shot('sheet-thanks'); await stands('with the thanks')
    f = await close('at the end'); flat(f, fault, 'after the sheet'); await shot('sheet-gone')
  })

  await scene('choice', async (fault) => {
    await go('/contact'); await find('main select[name="boutique"]'); await touch('main select[name="boutique"]'); await sleep(1500); await shot('choice-of-boutique')
    if (phone.kind === 'android') { await phone.back(); await sleep(800) } else { await phone.tap(20, 120); await sleep(800) }
    flat(await now(), fault, 'after the choice')
  })

  if (phone.kind === 'android') await scene('back-closes', async (fault) => {
    await go('/journal'); await go('/shop')
    await touch('header [data-open="menu"]'); await sleep(900); await phone.back(); await sleep(1500)
    let f = await now(); if (f.open || f.path !== '/shop') fault(`the phone's own Back with the menu open leads here: ${f.path}, open “${f.open}”`)
    await touch(':is(.dock, header) [data-open="enquire"]'); await sleep(1200); await phone.back(); await sleep(1500)
    f = await now(); if (f.open || f.path !== '/shop') fault(`the phone's own Back with the enquiry sheet open leads here: ${f.path}, open “${f.open}”`)
    await phone.back(); await sleep(2000); f = await now(); if (f.path !== '/journal') fault(`Back from the page leads to ${f.path}`)
  })

  await scene('dark', async (fault) => {
    await phone.dark(true); await sleep(1500)
    try {
      await go('/'); await shot('dark-home'); await go('/journal/article'); flat(await now(), fault, 'dark'); await shot('dark-article')
      await go('/contact'); await find('main input[name="name"]'); await shot('dark-form'); await go('/shop/full'); await touch('main [data-open="enquire"]'); await sleep(1200); await shot('dark-sheet')
    } finally { await phone.dark(false); await sleep(800) }
  })

  if (phone.kind === 'android') {
    await scene('letters', async (fault) => {
      // The browser is closed by the phone when this changes, so it is opened again each time.
      setting('system', 'font_scale', '1.3'); await sleep(2500); phone = await again(false)
      try { for (const [n, path] of [['home', '/'], ['piece', '/shop/full'], ['article', '/journal/article'], ['contact', '/contact']]) { await go(path); const f = await now(); flat(f, fault, `${n} with larger letters`); await shot(`letters-${n}`) }
        await phone.js(() => { document.querySelector('header [data-open="menu"]').click() }); await sleep(1000); await shot('letters-menu') } finally { setting('system', 'font_scale', '1.0'); await sleep(2000); phone = await again(false) }
    })
  }

  await scene('side', async (fault) => {
    await go('/'); await phone.turn(true)
    try {
      for (const [n, path] of [['home', '/'], ['piece', '/shop/full'], ['boutique', '/shop'], ['article', '/journal/article'], ['story', '/brides/story'], ['contact', '/contact']]) { await go(path); const f = await now(); flat(f, fault, `${n} on its side`); await shot(`side-${n}`) }
      await go('/shop/full')
      const [top, bottom, high] = await phone.js(() => { const m = document.querySelector('.gallery-track > *'); m.scrollIntoView({ block: 'center' }); const r = m.getBoundingClientRect(); return [r.top, r.bottom, innerHeight].map(Math.round) }); await drawn(); await shot('side-piece-whole')
      if (top < 0 || bottom > high) fault(`the photograph of a piece stands from ${top} to ${bottom}, and ${high} can be seen`)
      await phone.js(() => { scrollTo(0, 0) }); await sleep(500)
      for (const [n, sel] of [['enquire', '[data-open="enquire"][data-only]'], ['menu', '[data-open="menu"]']]) {
        await touch(sel); await sleep(1300); let f = await now(); if (f.open !== n) { fault(`on its side a tap on what opens “${n}” leaves this open: “${f.open}”`); continue }
        await shot(`side-${n}`); await touch(`#${n} [data-close]`); await sleep(1100); f = await now(); if (f.open) fault(`on its side “Close” leaves “${f.open}” open`)
      }
    } finally { await phone.turn(false) }
  })

  const signIn = async (pictures) => {
    await go('/admin/login', 5000); if (pictures) await shot('admin-sign-in')
    await touch('#field-email, input[name="email"]'); await sleep(900); await phone.type(who.email); await sleep(400)
    await touch('#field-password, input[name="password"]'); await sleep(900); if (pictures) await shot('admin-keyboard'); await phone.type(who.password); await sleep(400)
    if (phone.kind === 'android') { await phone.back(); await sleep(700) } else await phone.away()
    await touch('button[type="submit"]'); await sleep(9000); await phone.settle()
  }
  await scene('admin', async (fault) => {
    await signIn(true)
    let f = await now(); if (/login/.test(f.path)) fault(`signing in leads to ${f.path}`)
    if (f.view[2] !== 1) fault(`the admin is enlarged to ${f.view[2]} after typing`)
    await shot('admin-first-screen'); await phone.swipe(f.inner[0] * 0.95, f.inner[1] * 0.8, f.inner[0] * 0.95, f.inner[1] * 0.25); await sleep(1000); await shot('admin-first-screen-further')
    for (const [n, path] of [['pieces', '/admin/collections/pieces'], ['enquiries', '/admin/collections/enquiries'], ['gold-rate', '/admin/globals/gold-rate'], ['home', '/admin/globals/home']]) { await go(path, 5000); f = await now(); if (f.page[0] > f.inner[0] + 1) fault(`${n}: the page is ${f.page[0]} px wide on a screen of ${f.inner[0]}`); await shot(`admin-${n}`) }
    // One piece is changed and published, as a member of the staff would do it.
    const id = (await (await fetch(`${base}/api/pieces?where[slug][equals]=piece-1&depth=0`, { headers: { authorization: `JWT ${(await (await fetch(base + '/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(who) })).json()).token}` } })).json()).docs[0].id
    await go(`/admin/collections/pieces/${id}`, 7000); await shot('admin-piece')
    await touch('#field-name'); await sleep(900); await phone.type(' on a phone'); await sleep(4000); await shot('admin-piece-changed')
    if (phone.kind === 'android') { await phone.back(); await sleep(700) } else await phone.away()
    f = await now(); if (f.view[2] !== 1) fault(`the admin is enlarged to ${f.view[2]} after a change in a box`)
    await touch('#action-save'); await sleep(7000); await shot('admin-piece-published')
    const shown = await (await fetch(`${base}/shop/piece-1`)).text(); if (!/on a phone/.test(shown)) fault('what was changed and published on the phone is not on the site')
  })

  // Last, because the phone that is played on a computer may break down over them.
  for (const p of PAGES) if (FILMS.includes(p[0])) await look(p)
  await scene('film', async (fault) => {
    await go('/methodology')
    const m = await find('main video'); await phone.tap(m.x, m.y); await sleep(3500)
    let v = await phone.js(() => { const v = document.querySelector('main video'); return { paused: v.paused, time: v.currentTime, full: Boolean(v.webkitDisplayingFullscreen || document.fullscreenElement), error: v.error?.message, kind: v.currentSrc.split('.').pop() } })
    if (v.paused || !v.time) { await phone.js(() => { document.querySelector('main video').play().catch(() => {}) }); await sleep(2500); const w = await phone.js(() => { const v = document.querySelector('main video'); return { paused: v.paused, time: v.currentTime, error: v.error?.message } }); say(`   asked by the page: ${JSON.stringify(w)}`); if (!w.time) fault(`the film does not play: ${JSON.stringify([v, w])}`); else say('   a tap on its middle did not start it') }
    if (v.full) fault('the film leaves the page and fills the screen'); say(`   film ${JSON.stringify(v)}`); await shot('film-plays')
  })
  // The list of the library draws every film in it. The last of all, because the phone that is played on a computer breaks down over it.
  await scene('admin-library', async (fault) => { await go('/admin/collections/media', 6000); if (/login/.test((await now()).path)) { await signIn(false); await go('/admin/collections/media', 6000) } const f = await now(); if (f.page[0] > f.inner[0] + 1) fault(`the page is ${f.page[0]} px wide on a screen of ${f.inner[0]}`); if (/login/.test(f.path)) fault('nobody is signed in any more'); await shot('admin-library') })
}

/** Opens the browser of the phone, and once more when it does not answer at the start. */
const openPhone = async () => {
  if (kind !== 'ios') return android([PORT, PORT + 1])
  for (let i = 1; ; i++) try { return await iphone(base + '/') } catch (e) { if (i === 4) throw e; say(`   Safari does not answer after it was opened (${String(e?.message ?? e).slice(0, 120)}): once more`); await sleep(5000) }
}

async function main() {
  const store = await storageStandIn(PORT + 1); let running, phone
  try {
    await sql(`CREATE DATABASE ${name}`)
    const env = { DATABASE_URL: postgres.replace(/\/[^/]*$/, `/${name}`), PAYLOAD_SECRET: `try-secret-${name}-for-the-phones-only`, NEXT_PUBLIC_SITE_URL: base, INTERNAL_ORIGIN: base, NODE_ENV: 'production', CRON_SECRET: MARKERS.CRON_SECRET, SMTP_HOST: '', SMTP_PASS: '', INDEXNOW_KEY: '', ...store.env }
    const link = await runBeside('pnpm', ['-s', 'owner:link', who.email], { ...env, NODE_ENV: 'development' }), token = link.out.match(/\/admin\/reset\/([0-9a-f]{40})/)?.[1]
    if (!token) throw new Error(`The tables could not be made.\n${tail(link.out, 60)}`)
    say('The tables are there. Building.')
    const built = await runBeside('pnpm', ['run', 'build'], env); if (!built.ok) throw new Error(tail(built.out, 60))
    running = await startServer(PORT, env)
    const set = await fetch(`${base}/api/users/reset-password`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, password: who.password }) }); if (!set.ok) throw new Error(`Nobody can sign in: ${await set.text()}`)
    await fill(base, who); say('Filled with test entries.')
    if (kind === 'ios') { execFileSync('node', ['scripts/_phones/wake.mjs', process.argv[3] ?? 'iPhone 17e,iPhone 17'], { stdio: 'inherit', timeout: 900_000 }) }
    phone = await openPhone()
    say(`On ${phone.name}`)
    await use(phone, async (dead) => { await Promise.race([phone.end().catch(() => {}), sleep(10_000)]); if (dead) wake(); return (phone = await openPhone()) })
  } catch (e) { faults.push(`everything stopped: ${String(e?.stack ?? e).slice(0, 3000)}`); say(faults.at(-1)) } finally {
    writeFileSync(`${OUT}/facts.json`, JSON.stringify({ phone: phone?.name, faults, seen }, null, 1))
    if (running) writeFileSync(`${OUT}/server.txt`, running.log().slice(-60_000))
    await Promise.race([phone?.end().catch(() => {}), sleep(15_000)]); running?.stop(); await store.close(); await sql(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`).catch(() => {})
  }
  say(`\n${faults.length} fault(s)\n${faults.join('\n')}`)
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(0) })
