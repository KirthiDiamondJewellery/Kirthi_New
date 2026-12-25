import sharp from 'sharp'
import { check, until } from './lib'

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
    note('With the photograph gone from the storage it answered 503, and 200 as soon as it was there again.')
  })
}
