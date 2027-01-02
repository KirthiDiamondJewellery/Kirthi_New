import { paper } from '../../tests/paper'
import type { storageStandIn } from '../../tests/storageStandIn'
import { check, until } from './lib'

export type Stores = Pick<Awaited<ReturnType<typeof storageStandIn>>, 'files' | 'locked' | 'base'>

/** Words that stand in the made-up paper of this check, and nowhere else. */
const WORDS = 'SIGNED-BY-NOBODY-7733'

/** Only the store itself can tell where a paper lies, so this looks into both, and asks at the site as staff and as a stranger. */
export async function papersCheck(base: string, admin: { email: string; password: string }, { files, locked, base: host }: Stores) {
  await check('papers', 'A signed paper lies in the locked store alone, and only staff can open it', async ({ fail, note }) => {
    const { token } = (await (await fetch(base + '/api/users/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(admin) })).json()) as { token: string }
    const staff = { authorization: `JWT ${token}` }, form = new FormData()
    form.append('file', new Blob([new Uint8Array(paper(WORDS))], { type: 'application/pdf' }), 'verification-signed.pdf')
    form.append('_payload', JSON.stringify({ title: 'Verification paper', kind: 'Consent' }))
    const made = (await (await fetch(base + '/api/documents', { method: 'POST', headers: staff, body: form })).json()) as { doc?: { id: number; url: string } }
    if (!made.doc) throw new Error('A signed paper could not be uploaded: ' + JSON.stringify(made).slice(0, 300))
    const at = new URL(made.doc.url, base).pathname, lyingIn = (store: Stores['files']) => [...store].filter(([, f]) => f.data.includes(WORDS)).map(([place]) => place)
    const open = async (headers: Record<string, string> = {}) => { const r = await fetch(base + at, { headers }); return { status: r.status, text: await r.text(), kept: r.headers.get('cache-control') ?? '' } }
    const own = await open(staff), part = await open({ ...staff, range: 'bytes=0-7' }), stranger = await open()
    if (own.status !== 200 || !own.text.includes(WORDS)) fail(`Staff cannot open a signed paper (${own.status})`)
    if (part.status !== 206 || part.text !== '%PDF-1.4') fail(`A signed paper is not given out in pieces (${part.status})`)
    if (!own.kept.includes('no-store')) fail(`Somebody on the way may keep a copy of a signed paper: ${own.kept || 'nothing forbids it'}`)
    if (stranger.status < 400 || stranger.text.includes(WORDS)) fail(`A stranger can open a signed paper (${stranger.status})`)
    // The part of the site that makes small pictures fetches the large one for itself, and keeps what it has made for everybody.
    const small = await fetch(`${base}/_next/image?url=${encodeURIComponent(at)}&w=640&q=75`, { headers: staff })
    if (small.status !== 400) fail(`The site makes small pictures of papers (${small.status})`)
    const lies = lyingIn(locked), stray = lyingIn(files)
    if (stray.length) fail(`A signed paper lies in the open store: ${stray.join(', ')}`)
    if (lies.length !== 1) fail(`A signed paper lies in the locked store ${lies.length} times instead of once`)
    for (const place of lies) if ((await fetch(`${host}/private/${place}`)).ok) fail('The locked store gives out a signed paper without its key')
    await fetch(`${base}/api/documents/${made.doc.id}`, { method: 'DELETE', headers: staff })
    // Its file goes a moment after the answer.
    if (!(await until(async () => !lyingIn(locked).length, 5000, 100))) fail('A deleted paper is still in the locked store')
    note('A paper of the kind “Consent” was uploaded and deleted again. In between staff and a stranger asked for it, whole and in pieces, at the site and at the store. Both stores were searched for it, before and after.')
  })
}
