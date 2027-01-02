import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Certificate } from '@/components/Certificate'
import { checkAt, sizeInWords } from '@/lib/certificates'
import { shown } from '@/lib/shown'

const html = (el: React.ReactNode) => renderToStaticMarkup(el).replaceAll('&amp;', '&')

describe('the number of a certificate leads to the laboratory', () => {
  it('only when it looks like one of theirs', () => {
    expect(checkAt('GIA', ' 2141438171 ')).toEqual({ says: 'Check it at GIA', href: 'https://www.gia.edu/report-check?reportno=2141438171' })
    expect(checkAt('GIA', '2141 438 171')!.href).toBe('https://www.gia.edu/report-check?reportno=2141438171')
    expect(checkAt('IGI', 'lg 635416012')).toEqual({ says: 'Check it at IGI', href: 'https://www.igi.org/verify-your-report/?r=LG635416012' })
    // With the name of the laboratory before it, and with signs that nobody sees or other hyphens, as they come from a PDF or a telephone.
    for (const number of ['GIA 2141438171', '2141\u2013438\u2013171', '\u200e2141438171\u200b', '2141\u00a0438\u00a0171']) expect(checkAt('GIA', number)?.href, number).toBe('https://www.gia.edu/report-check?reportno=2141438171')
    expect(checkAt('IGI', 'IGI LG635416012')?.href).toBe('https://www.igi.org/verify-your-report/?r=LG635416012')
    for (const [lab, number] of [['GIA', '1'.repeat(40)], ['IGI', '1'.repeat(40)], ['GIA', '\uff12\uff11\uff14\uff11\uff14\uff13\uff18\uff11\uff17\uff11'], ['IGI', '<script>12345'], ['IGI', 'LG635416012/../x']] as const) expect(checkAt(lab, number), number).toBeNull()
    for (const number of ['412345678', 'F4K78946', 'LG10123456']) expect(checkAt('IGI', number), number).not.toBeNull()
    for (const [lab, number] of [['GIA', 'LG635416012'], ['GIA', '123'], ['GIA', '2141438171 and 2141438172'], ['GIA', '2141438171&x=1'], ['IGI', 'see paper'], ['IGI', '12'], ['IGI', 'LG635416012, LG635416013'], ['Other', '2141438171'], [null, '2141438171'], ['GIA', null], ['IGI', '']] as const) expect(checkAt(lab, number), `${lab} ${number}`).toBeNull()
  })
  it('and the number itself stays in the page as text', () => {
    const seen = html(<Certificate lab="GIA" number="2141438171" />)
    expect(seen).toBe('<p class="report">GIA report 2141438171</p><p class="checks"><a href="https://www.gia.edu/report-check?reportno=2141438171">Check it at GIA</a></p>')
    expect(html(<Certificate lab="Other" number="A 12" />)).toBe('<p class="report">Report A 12</p>')
    expect(html(<Certificate lab="IGI" number="on request" />)).toBe('<p class="report">IGI report on request</p>')
    expect(html(<Certificate />)).toBe('')
  })
})

describe('the file of a certificate', () => {
  const paper = { id: 7, kind: 'Certificate', visitorsMayOpen: true, filename: 'name-of-somebody.pdf', url: '/api/documents/file/name-of-somebody.pdf', title: 'For our records', mimeType: 'application/pdf', filesize: 348_000, prefix: 'locked/secret' }
  const on = (p: object) => shown({ certificateFile: { ...paper, ...p } }).certificateFile as never
  it('comes with a page only while an editor or the owner has said that visitors may open it, and then without its name', () => {
    expect(on({})).toEqual({ id: 7, mimeType: 'application/pdf', filesize: 348_000 })
    for (const not of [{ visitorsMayOpen: false }, { visitorsMayOpen: null }, { kind: 'Consent' }, { kind: 'Other' }, { kind: null }, { deletedAt: '2026-01-01' }]) expect(on(not), JSON.stringify(not)).toBeNull()
  })
  it('is a link that says what one will get', () => {
    expect(html(<Certificate lab="Other" file={on({})} />)).toContain('<a href="/api/documents/7/certificate">Open the certificate (PDF, 340\u00a0KB)</a>')
    expect(html(<Certificate file={on({ mimeType: 'image/jpeg', filesize: 2_400_000 })} />)).toBe('<p class="checks"><a href="/api/documents/7/certificate">Open the certificate (JPG, 2.3\u00a0MB)</a></p>')
    expect(html(<Certificate file={7 as never} />)).toBe('')
    expect([sizeInWords(900), sizeInWords(null)]).toEqual(['1\u00a0KB', null])
  })
})
