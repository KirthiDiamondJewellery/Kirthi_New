import { connect, createServer, type AddressInfo, type Socket } from 'node:net'
import pg from 'pg'
import { check, sleep } from './lib'

/**
 * The way from the site to its database, with a gate in it. While that is shut nothing goes through in either direction and
 * nobody is told, as when a computer stands still. What was sent meanwhile is not lost: it goes through when the gate opens.
 */
async function withGate(to: string) {
  const database = new URL(to), lines = new Set<Socket>(), held: [Socket, Buffer][] = []
  let shut = false
  const pass = (to: Socket, d: Buffer) => { if (shut) held.push([to, d]); else if (!to.destroyed) to.write(d) }
  const gate = createServer((site) => {
    const line = connect(Number(database.port || 5432), database.hostname)
    lines.add(site)
    site.on('data', (d) => pass(line, d)).on('error', () => {}).on('close', () => { lines.delete(site); line.destroy() })
    line.on('data', (d) => pass(site, d)).on('error', () => {}).on('close', () => site.destroy())
  })
  await new Promise<void>((ready) => gate.listen(0, '127.0.0.1', ready))
  return {
    url: Object.assign(new URL(to), { port: String((gate.address() as AddressInfo).port) }).href,
    shut: (now: boolean) => { shut = now; if (!now) for (const [to, d] of held.splice(0)) pass(to, d) },
    close: () => { for (const site of lines) site.destroy(); gate.close() },
  }
}

/**
 * A database that is gone says so at once ("outage"). Worse is one that falls silent: it takes every question and answers
 * none, and whoever asks waits. And one whose disk is full can be read and takes nothing new, which looks like health.
 * Both happen on the throwaway database while the site keeps running. For this check the site is started once more and
 * reaches its database through a gate. Tables that are merely locked would not be silence: all the others go on answering,
 * and the site takes that for a sign of life.
 */
export async function silenceCheck(base: string, admin: { email: string; password: string }, database: string, sql: (statement: string) => Promise<void>, env: Record<string, string>, anew: (more: Record<string, string>) => Promise<() => string>) {
  await check('silence', 'The database falls silent, or takes nothing new: nobody waits long, everybody is told, and all of it works again at once', async ({ fail, note }) => {
    // A name, a number and words that no other check uses, so that one trace of them is found.
    const visitor = { name: 'Silence Check 5528', phone: '+919744155280', message: 'Written while the database says nothing 5528.' }
    const get = async (path: string, body?: object) => {
      const t = Date.now(), r = await fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(60_000), ...(body ? { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) } : {}) })
      return { status: r.status, text: await r.text(), ms: Date.now() - t }
    }
    // What was asked for once is stored once, so each request has words of its own.
    let sentence = 0
    const ask = () => get('/enquire', { ...visitor, message: `${visitor.message} ${++sentence}` })
    const all = () => Promise.all([get('/'), get('/contact'), get('/contact?from=here'), ask(), ask(), get('/api/users/login', admin), get('/api/users/login', admin), get('/health')])
    const again = async (what: string) => {
      const [page, sent, signedIn] = await Promise.all([get('/contact'), ask(), get('/api/users/login', admin)])
      if (![page, sent, signedIn].every((r) => r.status === 200)) fail(`${what}, and the first visitors still get ${page.status} for a page, ${sent.status} for a request and ${signedIn.status} for signing in`)
    }
    const reader = new pg.Client({ connectionString: env.DATABASE_URL }), gate = await withGate(env.DATABASE_URL)
    await reader.connect()
    try {
      const log = await anew({ DATABASE_URL: gate.url })
      // Five seconds after the last change every page is made new a second time. Only what is asked for after that stays.
      await sleep(6000)
      await Promise.all([get('/'), get('/contact')])
      gate.shut(true)
      const answers = await all(), [home, page, , sent, , signedIn, , health] = answers, longest = Math.max(...answers.map((a) => a.ms))
      if (home.status !== 200 || home.ms > 2000) fail(`The home page was built before, and answers ${home.status} after ${home.ms} ms`)
      if (page.status < 500) fail(`A page that cannot be made answers ${page.status}`)
      if (sent.status !== 503 || !/could not be stored/.test(sent.text)) fail(`A request that cannot be stored is answered with ${sent.status} ${sent.text.slice(0, 200)}`)
      if (signedIn.status !== 503 || !/the database does not answer/.test(signedIn.text)) fail(`Whoever signs in hears ${signedIn.status} ${signedIn.text.slice(0, 200)}`)
      if (health.status !== 503 || health.text !== '{"ok":false,"database":"down"}') fail(`/health says ${health.status} ${health.text.slice(0, 200)}`)
      if (longest > 10_000) fail(`Somebody waited longer than ten seconds for a database that says nothing: ${answers.map((a) => a.ms).join(', ')} ms`)
      gate.shut(false)
      await again('The database answers again')
      note(`Of eight who came at once while the database said nothing, the last had an answer after ${(longest / 1000).toFixed(1)} seconds.`)

      const writing = async (how: string) => { await sql(`ALTER DATABASE ${database} ${how}`); await sql(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${database}' AND pid <> ${(await reader.query('SELECT pg_backend_pid() AS me')).rows[0].me}`); await sleep(500) }
      await writing('SET default_transaction_read_only = on')
      try {
        await sleep(10_500)
        const [refused, says] = [await ask(), await get('/health')]
        if (refused.status !== 503) fail(`A database that takes nothing new: a request is answered with ${refused.status} ${refused.text.slice(0, 200)}`)
        if (says.status !== 503 || !says.text.includes('"database":"read-only"')) fail(`A database that takes nothing new, and /health says ${says.status} ${says.text.slice(0, 200)}`)
      } finally { await writing('RESET default_transaction_read_only') }
      await again('The database takes new entries again')
      await sleep(10_500)
      const after = await get('/health')
      if (!/"database":"ok".*"requests":"lost"/.test(after.text)) fail(`Requests were lost within this hour, and /health says ${after.text.slice(0, 200)}`)
      await sleep(1500)
      const { rows } = await reader.query('SELECT * FROM problems'), written = JSON.stringify(rows) + log()
      if (!rows.some((r) => r.page === '/enquire')) fail('The owner does not learn that a request could not be stored')
      for (const trace of ['Silence Check 5528', '97441 ?55280', 'says nothing 5528', 'params: ']) if (new RegExp(trace, 'i').test(written)) fail(`A note about a fault, or the log of the server, holds words of a visitor (${trace})`)
    } finally { await reader.end().catch(() => {}); await anew({}); gate.close() }
  })
}
