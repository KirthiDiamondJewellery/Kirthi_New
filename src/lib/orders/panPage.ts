import { createHash } from 'node:crypto'
import { oneLine } from '../text'
import type { Order, Site } from './contract'
import { voucher } from './mails'

/** The page of the Income Tax Department that explains how a PAN is checked, and leads to the check. */
const DEPARTMENT = 'https://www.incometax.gov.in/iec/foportal/help/how-to-verify-pan'
const STYLE = `
:root { color-scheme: light }
body { margin: 0; background: #fff; color: #1c1a17; font: 17px/1.5 system-ui, sans-serif }
main { max-width: 34rem; margin: 0 auto; padding: 1.25rem 1.25rem 4rem }
h1 { font-size: 1.4rem; line-height: 1.25 } h2 { font-size: 1.1rem; margin-top: 2rem }
a { color: inherit; text-underline-offset: .2em } a, button { min-height: 48px }
.back { display: inline-flex; align-items: center }
dl { margin: 0; border-top: 1px solid #8b867d } dl div { padding: .75rem 0; border-bottom: 1px solid #8b867d }
dt { font-size: .9rem } dd { margin: 0; font-size: 1.35rem; font-weight: 600; letter-spacing: .04em; user-select: all; overflow-wrap: anywhere }
li { margin: 1rem 0 } li a { padding: .75rem 0 } li p { margin: .5rem 0 0 }
button { font: inherit; line-height: 1.3; padding: .6rem 1.5rem; border: 1px solid #1c1a17; border-radius: 999px; background: none; color: inherit }
.trial { padding: .75rem; border: 2px solid #8a1c1c; font-weight: 600 }
.voucher { display: none; white-space: pre-line }
@media print { main { display: none } .voucher { display: block; font-size: 11pt } @page { margin: 18mm } }`
const SCRIPT = `document.getElementById('print')?.addEventListener('click', () => window.print())`
const only = (text: string) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`
const HEADERS = {
  'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow',
  'content-security-policy': `default-src 'none'; style-src ${only(STYLE)}; script-src ${only(SCRIPT)}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
}
const safe = (text: string) => text.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`)

/** What was stored encrypted, or null when it is not what was stored: after the secret of the site was changed only noise comes out. */
export function opened(decrypt: (sealed: string) => string, sealed: string | null | undefined, shape: RegExp): string | null {
  if (!sealed) return null
  try { const text = decrypt(sealed); return shape.test(text) ? text : null } catch { return null }
}
export const PAN = /^[A-Z]{5}\d{4}[A-Z]$/, BORN = /^\d{4}-\d{2}-\d{2}$/

/**
 * The small page with a PAN (14.4). No browser keeps it, it brings nothing along from elsewhere and sends nothing anywhere,
 * and on paper it is the receipt voucher with the PAN, for the file of the house. `pan` is null when it can no longer be read.
 */
export function panPage({ order: o, site, pan, born }: { order: Order; site: Site; pan: string | null; born: string | null }): Response {
  const called = `order ${safe(o.number ?? o.reference)}`, row = (label: string, value?: string | null) => (value ? `<div><dt>${label}</dt><dd>${safe(value)}</dd></div>` : '')
  const read = pan && `<dl>${row('PAN', pan)}${row('Name on the card', oneLine(o.panName) || oneLine(o.buyerName))}${row('Date of birth', born?.split('-').reverse().join('/'))}</dl>
<p>It is written down that you opened it.</p>
${o.panProof ? '' : `<h2>What to do now</h2>
<ol>
<li><a href="${DEPARTMENT}" target="_blank" rel="noopener noreferrer">Open the page of the Income Tax Department</a><p>It wants the PAN, the name and the date of birth exactly as they stand here, and sends a code to your own mobile phone. One phone can do this five times a day.</p></li>
<li>Then go back to the order. If everything agrees, press “PAN checked”. If not, call the buyer first, then press “Ask for the PAN again”.</li>
</ol>`}
${o.number ? '<h2>For the file of the house</h2>\n<p>On paper this is the receipt voucher with the PAN. It is never sent by e-mail or WhatsApp.</p>\n<p><button type="button" id="print">Print the receipt voucher with the PAN</button></p>' : ''}`
  const body = `<!doctype html>
<html lang="en-IN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>The PAN for ${called}</title><style>${STYLE}</style></head>
<body>
<main>
${o.mode === 'test' ? '<p class="trial">Test order. Do not send anything.</p>' : ''}
<p><a class="back" href="/admin/collections/orders/${o.id}">Back to the order</a></p>
<h1>The PAN for ${called}</h1>
${read || '<p>This PAN can no longer be read, because the key of the site was changed after it was typed. Go back to the order, call the buyer, and press “Ask for the PAN again”.</p>'}
</main>
${pan && o.number ? `<div class="voucher">${safe(voucher(o, site, pan))}</div>` : ''}
<script>${SCRIPT}</script>
</body>
</html>`
  return new Response(body, { headers: HEADERS })
}
