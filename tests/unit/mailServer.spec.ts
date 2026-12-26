import { createServer } from 'node:net'
import type { AddressInfo } from 'node:net'
import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import { afterEach, describe, expect, it } from 'vitest'
import { mailServer } from '../../src/lib/mailServer'

/** A mail server that speaks openly, as one does behind a line on which somebody has struck out its offer to speak in code. */
async function open() {
  const heard: string[] = []
  const server = createServer((s) => {
    let text = false
    s.on('error', () => {}); s.write('220 open.test\r\n')
    s.on('data', (d) => {
      for (const line of d.toString().split('\r\n').filter(Boolean)) {
        heard.push(line)
        if (text) { if (line === '.') { text = false; s.write('250 kept\r\n') } continue }
        if (/^EHLO/i.test(line)) s.write('250-open.test\r\n250 AUTH PLAIN\r\n')
        else if (/^AUTH/i.test(line)) s.write('235 welcome\r\n')
        else if (/^STARTTLS/i.test(line)) s.write('502 not known here\r\n')
        else if (/^DATA/i.test(line)) { text = true; s.write('354 go on\r\n') }
        else s.write('250 fine\r\n')
      }
    })
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  close = () => server.close()
  return { heard, port: String((server.address() as AddressInfo).port) }
}
let close = () => {}
afterEach(() => close())

/** What the site would say to the server of that name, said to the one above instead. */
const send = async (settings: Record<string, string>) => {
  const adapter = await nodemailerAdapter({ skipVerify: true, defaultFromAddress: 'website@house.test', defaultFromName: 'The house', transportOptions: { ...mailServer(settings), host: '127.0.0.1' } })
  return adapter({ payload: {} as never }).sendEmail({ to: 'boutique@house.test', subject: 'A request', text: 'From Anitha, +91 98470 55670' })
}

describe('The mail server', () => {
  it('hears neither the password nor a customer’s name as long as it does not speak in code', async () => {
    const { heard, port } = await open()
    await expect(send({ SMTP_HOST: 'smtp.house.test', SMTP_PORT: port, SMTP_USER: 'house', SMTP_PASS: 'a-secret' })).rejects.toThrow(/STARTTLS/)
    expect(heard.filter((l) => /^(AUTH|MAIL|RCPT|DATA)|Anitha/i.test(l))).toEqual([])
  })
  it('may speak openly on this computer, for a trial', async () => {
    const { heard, port } = await open()
    await send({ SMTP_HOST: '127.0.0.1', SMTP_PORT: port, SMTP_USER: 'house', SMTP_PASS: 'a-secret' })
    expect(heard.some((l) => l.includes('Anitha'))).toBe(true)
  })
  it('is asked on 587 unless another port is set, and given up within seconds', () => {
    expect(mailServer({ SMTP_HOST: 'smtp.house.test' })).toMatchObject({ host: 'smtp.house.test', port: 587, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 })
    expect(mailServer({ SMTP_HOST: 'smtp.house.test', SMTP_PORT: '465' }).port).toBe(465)
  })
})
