import { existsSync, readFileSync } from 'node:fs'
import { connect } from 'node:net'
import sharp from 'sharp'
import { check, until } from './lib'

/** What nobody of the house sends: a phone that loses its connection in the middle of a sign-in, and requests that make no sense. */
async function strangers(base: string) {
  const { hostname, port, host } = new URL(base), json = { 'content-type': 'application/json' }
  await new Promise<void>((done) => {
    const line = connect(Number(port), hostname, () => { line.write(`POST /api/users/login HTTP/1.1\r\nHost: ${host}\r\nContent-Type: application/json\r\nContent-Length: 500\r\n\r\n{"email":`); setTimeout(() => { line.destroy(); done() }, 700) }).on('error', () => done())
  })
  const names = '.next/server/server-reference-manifest.json', functions = existsSync(names) ? Object.keys((JSON.parse(readFileSync(names, 'utf8')) as { node: object }).node) : []
  // A form of the old kind names the function inside itself, and can be sent to any page.
  const part = (name: string, value = '') => `--x\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`
  const forms = [part('0', '["words of a stranger"]') + '--x--\r\n', part('0', '["words'), part('words', 'words of a stranger') + '--x--\r\n', part('$ACTION_REF_1') + part('$ACTION_1:0', '{"id":"x","bound":"$@1"}') + '--x--\r\n', ...functions.map((id) => part(`$ACTION_ID_${id}`) + '--x--\r\n')]
  await Promise.all([
    fetch(`${base}/enquire`, { method: 'POST', headers: { ...json, accept: 'application/json' }, body: 'null' }),
    fetch(`${base}/api/pieces`, { method: 'POST', headers: { ...json, 'X-HTTP-Method-Override': 'GET' }, body: '{"words of a stranger' }),
    fetch(`${base}/api/pieces?where=words`), fetch(`${base}/api/pieces/%E0`), fetch(`${base}/contact`, { headers: { RSC: '1', 'Next-Router-State-Tree': 'words' } }),
    ...functions.flatMap((id) => ['[{"name":"words of a stranger"}]', '[{"name":"render-list","args":{}}]', '{"words', 'null', '5', '["AAAA"]', '["$K1"]', '["$B1"]'].map((body) => fetch(`${base}/admin/login`, { method: 'POST', headers: { 'Next-Action': id, 'content-type': 'text/plain;charset=UTF-8' }, body }))),
    ...forms.flatMap((body) => [['/admin/login'], ['/contact'], ...functions.map((id) => ['/admin/login', id])].map(([page, id]) => fetch(base + page, { method: 'POST', headers: { 'content-type': 'multipart/form-data; boundary=x', ...(id && { 'Next-Action': id }) }, body }))),
  ])
}

/**
 * A service outside asks /health every few minutes, and wakes somebody when it does not say that all is well. So it has to
 * know a photograph that visitors see from one that the storage has lost. This has to be the first question of a run: a
 * look at the photographs that went well counts for five minutes.
 */
export async function healthCheck(base: string, admin: { email: string; password: string }, stored: Map<string, unknown>) {
  await check('health', '/health: all is well with a photograph on the site, and not when the storage has lost it', async ({ fail, note }) => {
    const { token } = (await (await fetch(base + '/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(admin) })).json()) as { token: string }
    const headers = { authorization: `JWT ${token}` }, form = new FormData()
    form.append('file', new Blob([new Uint8Array(await sharp({ create: { width: 640, height: 800, channels: 3, background: '#8a6a2c' } }).jpeg().toBuffer())], { type: 'image/jpeg' }), 'health.jpg')
    form.append('_payload', JSON.stringify({ alt: 'A plain ground', provenance: 'original', source: 'Verification run', takenOn: '2026-01-01' }))
    const made = (await (await fetch(base + '/api/media', { method: 'POST', headers, body: form })).json()) as { doc?: { id: number } }
    if (!made.doc) throw new Error('Test upload failed: ' + JSON.stringify(made).slice(0, 300))
    const says = async () => { const r = await fetch(base + '/health'); return `${r.status} ${(await r.text()).slice(0, 200)}` }
    const files = [...stored].filter(([name]) => name.includes('health'))
    for (const [name] of files) stored.delete(name)
    const lost = await says()
    if (!files.length || !/^503 .*"photographs":"down"/.test(lost)) fail(`The storage has lost the photograph of the site, and /health says ${lost}`)
    for (const [name, file] of files) stored.set(name, file)
    // The answer is kept for ten seconds.
    if (!(await until(async () => (await says()).startsWith('200 '), 14_000, 2000))) fail(`The photograph is on the site, and /health says ${await says()}`)
    await fetch(`${base}/api/media/${made.doc.id}`, { method: 'DELETE', headers })
    const faults = async () => ((await (await fetch(`${base}/api/problems?limit=50&depth=0`, { headers })).json()) as { docs: { page: string; message: string; times: number }[] }).docs.map((d) => `${d.page}: ${d.message} (${d.times})`).sort()
    const before = await faults()
    await strangers(base)
    await new Promise((r) => setTimeout(r, 11_000))
    const more = (await faults()).filter((f) => !before.includes(f)), then = await says()
    if (more.length || !then.startsWith('200 ')) fail(`What strangers sent was noted as a fault of the site: ${more.join('; ') || 'nothing on the list'}. /health says ${then}`)
    note('With the photograph gone from the storage it answered 503, and 200 as soon as it was there again. A sign-in that broke off and requests that make no sense left no trace.')
  })
}
