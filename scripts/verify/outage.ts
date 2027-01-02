import pg from 'pg'
import { check, openChromium, sleep, until } from './lib'

/**
 * The database goes away for half a minute, on the throwaway one, while the site keeps running. Pages that were built stay,
 * the others say in plain words what is wrong, a request is not thanked for, and the site comes back without a restart.
 * What the visitor wrote is kept nowhere: not among the faults, and not in what the server says, which others may read.
 */
export async function outageCheck(base: string, database: string, sql: (statement: string) => Promise<void>, env: Record<string, string>, log: () => string) {
  await check('outage', 'The database is gone for a moment: what was built stays, the rest says so, and the site recovers by itself', async ({ fail, note }) => {
    // A name, a number and words that no other check uses, so that one trace of them is found.
    const visitor = { name: 'Outage Check 4417', phone: '+919744177130', message: 'Written while the database is away 4417.' }
    const get = async (path: string, init?: RequestInit) => { const r = await fetch(base + path, { redirect: 'manual', ...init }); return { status: r.status, text: await r.text() } }
    const well = await get('/health')
    if (well.status !== 200) fail(`/health answers ${well.status} while all is well: ${well.text.slice(0, 200)}`)
    // Five seconds after the last change every page is made new a second time. Only what is asked for after that stays.
    await sleep(6000)
    await get('/')
    await sql(`ALTER DATABASE ${database} WITH ALLOW_CONNECTIONS false`)
    const browser = await openChromium()
    try {
      await sql(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${database}'`)
      await sleep(10_500) // the answer of /health is kept for ten seconds
      const [home, health, sent] = await Promise.all([get('/'), get('/health'), get('/enquire', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(visitor) })])
      if (home.status !== 200) fail(`The home page was built before and still answers ${home.status}`)
      if (health.status !== 503) fail(`/health answers ${health.status} without a database`)
      if (sent.status !== 503 || !/could not be stored/.test(sent.text)) fail(`A request that cannot be stored is answered with ${sent.status} ${sent.text.slice(0, 200)}`)
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
      const r = await page.goto(base + '/contact')
      const said = await page.locator('h1').first().textContent({ timeout: 5000 }).catch(() => null)
      if ((r?.status() ?? 0) < 500 || !/could not be shown/i.test(said ?? '')) fail(`A page that cannot be made answers ${r?.status()} and says “${said}”`)
      await page.screenshot({ path: 'verify-report/screens/outage.png' })
      // Somebody who has just paid must not take it for a reason to pay again. Everybody else reads nothing of paying.
      const paying = await browser.newPage()
      await paying.goto(`${base}/order/${'a'.repeat(40)}`)
      const [atOrder, elsewhere] = await Promise.all([paying, page].map((p) => p.getByText('please do not pay a second time').count()))
      if (atOrder !== 1 || elsewhere) fail(`“Please do not pay a second time” stands ${atOrder} times on the page of an order that cannot be shown, and ${elsewhere} times on another page`)
      await paying.close()
      const signIn = await get('/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'somebody@test.invalid', password: 'a wrong one' }) })
      if (signIn.status !== 503) fail(`A sign-in that nobody can look up is answered with ${signIn.status} ${signIn.text.slice(0, 200)}`)
      // "Try again" has to work once the database is back, without loading the page by hand.
      await sql(`ALTER DATABASE ${database} WITH ALLOW_CONNECTIONS true`)
      const back = await until(async () => { const { text } = await get('/health'); return /"database":"ok"/.test(text) && text }, 30_000, 2000)
      if (!back) fail('The site did not come back within half a minute after the database did')
      // That somebody could not sign in, and that a request was lost, /health goes on saying for an hour.
      else if (!/"signIn":"down","requests":"lost"/.test(back)) fail(`/health has forgotten who was turned away in the meantime: ${back}`)
      await page.getByRole('button', { name: 'Try again' }).click()
      await page.waitForFunction(() => !/could not be shown/i.test(document.querySelector('h1')?.textContent ?? ''), undefined, { timeout: 10_000 }).catch(() => fail('“Try again” still shows the fault after the database is back'))
      // The page that could not be made is on the owner's list within a minute, although nobody meets the fault again.
      const told = await until(async () => { const db = new pg.Client({ connectionString: env.DATABASE_URL }); await db.connect(); return (await db.query(`SELECT 1 FROM problems WHERE page = '/contact'`).finally(() => db.end())).rowCount }, 75_000, 3000)
      if (!told) fail('The owner never hears that a page could not be shown while the database was away')
      note('The home page stayed, a request was refused with the reason, and “Try again” opened the page once the database was back.')
    } finally {
      await sql(`ALTER DATABASE ${database} WITH ALLOW_CONNECTIONS true`)
      await browser.close()
    }
    await sleep(1500) // a fault is noted after the answer has gone
    const reader = new pg.Client({ connectionString: env.DATABASE_URL })
    await reader.connect()
    const { rows } = await reader.query('SELECT * FROM problems').finally(() => reader.end())
    const traces = (text: string) => ['Outage Check 4417', '97441 ?77130', 'database is away 4417'].filter((t) => new RegExp(t, 'i').test(text))
    for (const t of traces(JSON.stringify(rows))) fail(`A note about a fault holds words of a visitor (${t})`)
    for (const t of traces(log())) fail(`The log of the server holds words of a visitor (${t})`)
    note(`Nothing the visitor wrote stands among the ${rows.length} faults noted so far, nor in the ${log().split('\n').length} lines the server has written.`)
  })
}
