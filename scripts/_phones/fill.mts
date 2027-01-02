// @ts-nocheck
/** Fills an empty site with test entries: every kind of page the house can have, with drawn pictures. Nothing of the house is in it. */
import fs from 'node:fs'
import sharp from 'sharp'
import { STAGES } from './stages.mjs'
import { workbench } from '../verify/templates'
import { until } from '../verify/lib'

const rich = (...paras: string[]) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children: paras.map((text) => ({ type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', textFormat: 0, children: [{ type: 'text', text, format: 0, detail: 0, mode: 'normal', style: '', version: 1 }] })) } })
const LONG = 'A paragraph of ordinary length, as it stands in an article or on a page of the house. It runs over several lines on a phone, so that the measure, the leading and the ground can be judged, and the hand has something to scroll.'

export async function fill(base: string, who: { email: string; password: string }) {
  const { auth, post, upload, send } = await workbench(base, who)
  const need = async (list: string, data: Record<string, unknown>) => {
    const r = await post(`/api/${list}`, data)
    if (!r.doc) throw new Error(`${list} “${String(data.slug ?? data.title ?? data.name)}”: ${JSON.stringify(r).slice(0, 400)}`)
    return r.doc.id
  }
  const set = async (name: string, data: Record<string, unknown>) => {
    const r = await fetch(`${base}/api/globals/${name}`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(data) })
    if (!r.ok) throw new Error(`${name}: ${(await r.text()).slice(0, 300)}`)
  }
  const one = await upload('one.jpg', 205, { alt: 'A test picture, blue' }), two = await upload('two.jpg', 28, { alt: 'A test picture, brown', caption: 'Shown for scale' })
  const three = await upload('three.jpg', 60, { alt: 'A test picture, green' }), wide = await upload('wide.jpg', 200, { alt: 'A wide test picture' }, 3000, 2000), tall = await upload('tall.jpg', 300, { alt: 'A tall test picture' }, 1800, 3000)
  const still = await upload('still.jpg', 220, { alt: 'The still of a film' }, 1920, 1080)
  const film = await send('/api/media', { name: 'film.webm', type: 'video/webm', bytes: fs.readFileSync('scripts/verify/film.webm') }, { alt: 'A short test film', caption: 'A test film', poster: still, provenance: 'original', source: 'Test', takenOn: '2026-01-01' })
  // Safari plays no WebM without help on some systems, so the same few seconds stand there as MP4 as well.
  const mp4 = fs.existsSync('scripts/_phones/film.mp4') ? await send('/api/media', { name: 'film.mp4', type: 'video/mp4', bytes: fs.readFileSync('scripts/_phones/film.mp4') }, { alt: 'A short test film', caption: 'A test film', poster: still, provenance: 'original', source: 'Test', takenOn: '2026-01-01' }) : film
  const paper = await send('/api/documents', { name: 'paper.png', type: 'image/png', bytes: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }, { title: 'A test paper', kind: 'Consent' })
  const consent = { confirmed: true, document: paper, notes: 'test' }, live = { _status: 'published' }

  await fillIn('site-settings', { defaultDescription: 'What this test site is about.' })
  const hours = [{ days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '10:00', closes: '19:00' }]
  await need('boutiques', { name: 'First test boutique', slug: 'boutique-one', sortOrder: 1, streetAddress: '1 Test Road\nTest Town', locality: 'Kochi', region: 'Kerala', postalCode: '682024', phone: '+91 98470 55501', whatsapp: '+91 98470 55501', email: 'one@example.com', mapUrl: 'https://www.google.com/maps/place/x', directionsUrl: 'https://www.google.com/maps/dir/x', parking: 'In front of the building.', hours, exterior: [{ item: one, caption: 'The entrance' }], interior: [{ item: two }], services: ['Resizing'], languages: ['Malayalam', 'English'], ...live })
  await need('boutiques', { name: 'Second test boutique', slug: 'boutique-two', sortOrder: 2, streetAddress: '2 Test Road', locality: 'Calicut', phone: '+91 98470 55502', hours, ...live })
  const pieces: number[] = []
  for (let i = 1; i <= 8; i++) pieces.push(await need('pieces', { name: `Test piece ${i}`, slug: `piece-${i}`, category: i % 2 ? 'Ring' : 'Necklace', images: i % 4 ? [{ image: [one, two, three, tall][i % 4], role: 'hero' }] : [], ...live }))
  await fillIn('gold-rate', { rate22: 11615, rateDate: `${new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)}T00:00:00.000Z`, keepDays: 3, automatic: false })
  await need('pieces', {
    name: 'A ring for the phone', slug: 'full', reference: 'KD-0001', category: 'Ring', shortDescription: 'A test ring made for one stone.', description: rich('The ring was drawn for the stone it holds.'), designStory: rich('Four claws, cut by hand, hold the stone above a tapered band.', LONG),
    images: [{ image: one, role: 'hero' }, { image: two, role: 'on-body' }, { image: wide, role: 'detail' }, { image: three, role: 'sketch' }], film: mp4, metal: 'Gold', purity: '18kt', grossWeight: 4.2, netWeight: 3.9, dimensions: '6.5 mm head', sizes: 'Made to size', hallmark: 'BIS hallmarked',
    stones: [{ type: 'Diamond', origin: 'natural', shape: 'Round brilliant', carat: 1.01, colour: 'F', clarity: 'VS1', cut: 'Excellent', count: 1, setting: 'Four-claw' }], certificateLab: 'GIA', certificateNumber: '0000000000', availability: 'made-to-order', leadTime: '2 weeks', care: 'Clean with a soft brush.',
    goldWeight: 4.2, goldPurity: '18kt', diamondValue: 250000, labour: 18000, relatedPieces: pieces.slice(0, 3), ...live,
  })
  await need('collections', { name: 'A test collection', slug: 'collection', season: '2026', concept: rich('The idea behind the collection, in a sentence.'), hero: wide, pieces: pieces.slice(0, 5), ...live })
  await need('collections', { name: 'Another collection', slug: 'collection-2', hero: tall, ...live })
  const author = await need('authors', { name: 'Test Author', credentials: 'Graduate gemologist (test entry)', biography: 'Writes for the test.' })
  const faq = await need('faqs', { question: 'Is one report stricter than the other?', answer: 'Both grade to published standards; a stone is judged by its own report.', ...live })
  for (let i = 1; i <= 5; i++) await need('journal', { title: `Test article ${i}`, slug: `article-${i}`, summary: `Summary of test article ${i}.`, directAnswer: `Direct answer of test article ${i}.`, author, category: i % 2 ? 'Craft' : 'Guide', cover: i % 2 ? wide : undefined, publishedOn: `2026-0${i}-10T00:00:00.000Z`, ...live })
  await need('journal', {
    title: 'Which report should you choose?', slug: 'article', subtitle: 'What each laboratory grades, and how to read the report.', summary: 'How reports differ and how to read either.', directAnswer: 'Choose the report that comes with the stone you prefer, and read it: both laboratories grade cut, colour, clarity and carat to published standards.',
    author, category: 'Certification', cover: one, publishedOn: '2026-11-01T00:00:00.000Z', updatedOn: '2026-11-20T00:00:00.000Z', faqs: [faq], relatedPieces: [pieces[1]], takeaways: [{ text: 'Read the report number against the laboratory’s own records.' }, { text: 'Compare stones, not laboratories.' }], sources: [{ title: 'A source with a link', url: 'https://example.com/' }],
    layout: [{ blockType: 'richText', body: rich(LONG, LONG) }, { blockType: 'comparisonTable', heading: 'Four settings', columns: ['Four-claw', 'Bezel', 'Channel', 'Pavé'].map((label) => ({ label })), rows: [{ label: 'Light', cells: ['Much', 'Little', 'Some', 'Much'].map((value) => ({ value })) }, { label: 'Protection', cells: ['Some', 'Much', 'Much', 'Little'].map((value) => ({ value })) }] }, { blockType: 'image', media: wide, caption: 'A caption inside the article' }, { blockType: 'pullQuote', quote: 'Compare stones, not laboratories.' }, { blockType: 'richText', body: rich(LONG) }], ...live,
  })
  const story = await need('bridal-stories', { title: 'A test story', slug: 'story', sortOrder: 1, brideName: 'A. N.', location: 'Thrissur', weddingDate: '2026-02-14T12:00:00.000Z', featured: true, hero: tall, gallery: [{ item: one, caption: 'On the steps' }, { item: two }, { item: tall }, { item: wide, caption: 'Laid out', credit: 'Test studio' }], films: [{ item: mp4 }], pieces: [pieces[0], pieces[1]], quote: 'She held it up to the window before she would say anything.', timeTaken: 'Eleven weeks from the first drawing', layout: [{ blockType: 'richText', body: rich(LONG) }], consent, ...live })
  await need('bridal-stories', { title: 'A second story', slug: 'story-2', sortOrder: 2, hero: wide, location: 'Calicut', weddingDate: '2025-12-20T12:00:00.000Z', consent, ...live })
  const commission = await need('case-studies', { title: 'A test commission', slug: 'commission', sortOrder: 1, featured: true, brief: rich('The client brought nine stones and an old photograph.'), sketches: [{ item: three, caption: 'The drawing' }], stoneSelection: rich('Seven of the nine stones were used.'), making: [{ title: 'The structure', text: 'Each link was made flat.', media: wide }, { title: 'Polish', text: 'The inside first.' }], finished: [{ item: one, caption: 'Finished' }], timeTaken: 'Four weeks from the agreed drawing', clientQuote: 'I asked for something quiet, and it is.', consent, ...live })
  await need('timeline', { year: '1975', title: 'The first date.', text: 'Words about the first date.', media: wide })
  await need('timeline', { year: '2006', title: 'The second date.', text: 'Words about the second date.' })
  await need('techniques', { name: 'Hand setting', explanation: 'Each prong is cut for the one stone it holds.', photographs: [{ item: wide, caption: 'Under the loupe' }], sortOrder: 1 })
  await need('people', { name: 'Test Person', role: 'Setter', credentials: 'Thirty years at the bench', biography: 'Sets every stone above one carat.', portrait: tall, sortOrder: 1 })
  const page = (slug: string, title: string, kicker: string, introduction: string, layout: unknown[]) => need('pages', { slug, title, kicker, introduction, layout, ...live })
  const talk = { blockType: 'callToAction', heading: 'Start with a conversation', action: 'consultation' }
  await page('bespoke', 'Custom Jewellery', 'From the drawing', 'A piece that begins with a drawing.', [{ blockType: 'beforeAfter', before: three, beforeLabel: 'Sketch', after: one, afterLabel: 'Finished piece' }, { blockType: 'processSteps', heading: 'How it goes', steps: [{ title: 'The conversation', text: LONG }, { title: 'The drawing', text: 'You see it first on paper.' }] }, { blockType: 'commissionSelection', heading: 'Commissions', mode: 'manual', commissions: [commission] }, talk])
  await page('brides', 'Kirthi Brides', 'For one day', 'Pieces made for a wedding.', [{ blockType: 'bridalSelection', heading: 'Stories', mode: 'latest', limit: 6 }, talk])
  await page('methodology', 'Our Methodology', 'At the bench', 'How a piece is made here.', [{ blockType: 'film', film: mp4, poster: still }, { blockType: 'techniques', heading: 'How it is done', mode: 'all' }, { blockType: 'facts' }])
  await page('heritage', 'The Heritage', 'Dates', 'What happened, in order.', [{ blockType: 'timeline', heading: 'Dates', mode: 'all' }, { blockType: 'image', media: wide, width: 'full' }, { blockType: 'richText', body: rich(LONG) }])
  const stages = [] as number[]
  for (const [i, svg] of STAGES.entries()) stages.push(await send('/api/media', { name: `stage-${i + 1}.jpg`, type: 'image/jpeg', bytes: await sharp(Buffer.from(svg)).resize(1600, 1600).jpeg({ quality: 92 }).toBuffer() }, { alt: `Stage ${i + 1} of a drawn ring`, provenance: 'original', source: 'Test', takenOn: '2026-01-01' }))
  const SAID = ['It is chosen first, with its report open beside it. Its measurements decide how high the ring will stand and how far apart the prongs have to be.', 'Front and side, at life size, on grey card. The stone lies on the one that is drawn, so that nobody has to imagine anything.', 'The ring is cut in wax and weighed. One prong is still open: the stone has to be able to come in.', 'Cast, filed and set. The setter cuts a small seat into each prong, lays the stone in and bends the first of them over its edge.', 'All prongs are closed and polished, the inside of the band as well. It lies on its own drawing once more before it leaves the bench.']
  await page('told', 'Told while scrolling', 'Test', 'Words before the story.', [{ blockType: 'richText', body: rich(LONG) }, { blockType: 'scrollSequence', heading: 'One ring in five stages', steps: ['The stone', 'The drawing', 'Wax', 'Gold', 'The ring'].map((title, i) => ({ title, text: SAID[i], media: stages[i] })) }, { blockType: 'richText', body: rich(LONG, LONG, LONG, LONG) }])
  await page('maison', 'The Maison', 'People', 'The people of the house.', [{ blockType: 'people', heading: 'The people', mode: 'all' }, { blockType: 'boutiqueCard' }])
  await page('blocks', 'Pictures in every form', 'Test', 'Galleries, pairs and a slider.', [{ blockType: 'gallery', style: 'swipe', items: [one, two, wide, tall].map((item) => ({ item })) }, { blockType: 'imagePair', first: one, second: two }, { blockType: 'gallery', style: 'grid', items: [three, tall, one, wide].map((item) => ({ item })) }, { blockType: 'faqGroup', heading: 'Questions', faqs: [faq] }])
  await need('policies', { title: 'A test policy', slug: 'policy', summary: 'What can be exchanged, and how.', body: rich(LONG, 'The second clause.'), lastReviewed: '2026-11-15T00:00:00.000Z', ...live })
  const logo = await send('/api/media', { name: 'logo-wide.png', type: 'image/png', bytes: await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="260"><circle cx="130" cy="130" r="100" fill="none" stroke="#c9a55f" stroke-width="20"/><text x="270" y="175" font-size="130" font-family="serif" fill="#c9a55f">TEST HOUSE</text></svg>')).png().toBuffer() }, { alt: 'A test logo', provenance: 'original', source: 'Test', takenOn: '2026-01-01' })
  const fillIn = async (g: string, d: object) => { const r = await fetch(`${base}/api/globals/${g}`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(d) }); if (!r.ok) throw new Error(g + (await r.text()).slice(0, 300)) }
  await fillIn('site-settings', { logo })
  await fillIn('announcements', { items: [{ text: 'Both boutiques are closed from Tuesday, 13 April to Thursday, 15 April for Vishu, as ever.', link: '/policy' }] })
  const under = (...all: [string, string][]) => all.map(([label, link]) => ({ label, link }))
  await fillIn('navigation', { menu: [{ label: 'The Boutique', link: '/shop', description: 'Finished pieces.', children: under(['The collection', '/shop/collections/collection'], ['The full piece', '/shop/full']) }, { label: 'Custom Jewellery', link: '/bespoke' }, { label: 'Kirthi Brides', link: '/brides', children: under(['A story', '/brides/story']) }, { label: 'Our Methodology', link: '/methodology' }, { label: 'The Heritage', link: '/heritage' }, { label: 'The Maison', link: '/maison', children: under(['A boutique', '/boutique-one'], ['Our answers', '/blocks']) }, { label: 'The Journal', link: '/journal' }] })
  if (!(await until(async () => (await fetch(`${base}/policy`)).status === 200 && (await fetch(`${base}/shop/full`)).status === 200, 30_000, 1000))) throw new Error('The test pages did not appear')
  return { story }
}

export const PAGES: [name: string, path: string][] = [
  ['home', '/'], ['boutique', '/shop'], ['piece', '/shop/full'], ['collection', '/shop/collections/collection'], ['brides', '/brides'], ['story', '/brides/story'], ['custom', '/bespoke'], ['commission', '/bespoke/commission'],
  ['methodology', '/methodology'], ['heritage', '/heritage'], ['maison', '/maison'], ['journal', '/journal'], ['article', '/journal/article'], ['contact', '/contact'], ['one-boutique', '/boutique-one'], ['blocks', '/blocks'], ['policy', '/policy'], ['missing', '/no-such-page'],
]
