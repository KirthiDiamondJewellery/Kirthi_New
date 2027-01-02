import { createServer, type AddressInfo, type Socket } from 'node:net'

export type Caught = { from: string; to: string; replyTo: string; subject: string; text: string }

const bytes = (s: string) => Buffer.from(s, 'latin1')
/** "=E2=82=B9 5,000" as it was before it was made fit for the way. */
const unquoted = (s: string) => bytes(s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))).toString('utf8')
const header = (head: string, name: string) => new RegExp(`^${name}:[ \\t]*(.*)$`, 'im').exec(head.replace(/\r\n[ \t]+/g, ' '))?.[1] ?? ''
/** The subject may be written in pieces, each with its own way of writing. */
const inWords = (s: string) => s.replace(/\?=\s+=\?/g, '?==?').replace(/=\?utf-8\?([QB])\?(.*?)\?=/gi, (_, how: string, part: string) => (how.toUpperCase() === 'B' ? Buffer.from(part, 'base64').toString('utf8') : unquoted(part.replaceAll('_', ' '))))
/** The text of a mail; of one that has several parts, the first that is plain text. */
function textOf(mail: string): string {
  const cut = mail.indexOf('\r\n\r\n'), head = mail.slice(0, cut), body = mail.slice(cut + 4)
  const boundary = /boundary="?([^";\r\n]+)/i.exec(header(head, 'content-type'))?.[1]
  if (boundary) { const parts = body.split(`--${boundary}`).slice(1, -1).map((p) => p.replace(/^\r\n/, '')); return textOf(parts.find((p) => /^content-type: text\/plain/im.test(p)) ?? parts[0]) }
  const how = header(head, 'content-transfer-encoding').toLowerCase()
  return (how === 'base64' ? Buffer.from(body, 'base64').toString('utf8') : how === 'quoted-printable' ? unquoted(body) : bytes(body).toString('utf8')).replaceAll('\r\n', '\n').trim()
}

/** A mail server on this machine that keeps what it gets, so that no test ever writes to anybody. It takes every name and every password, and as many milliseconds for each mail as `slow` says. */
export async function mailSink(port = 0): Promise<{ port: number; mails: Caught[]; slow: number; close: () => Promise<void> }> {
  const mails: Caught[] = [], open = new Set<Socket>(), sink = { port, mails, slow: 0, close: () => new Promise<void>((done) => { server.close(() => done()); for (const s of open) s.destroy() }) }
  const server = createServer((socket) => {
    let from = '', to: string[] = [], letter: string[] | null = null, rest = ''
    const say = (line: string) => socket.write(`${line}\r\n`)
    const address = (line: string) => /<([^>]*)>/.exec(line)?.[1] ?? ''
    const heard = (line: string) => {
      if (letter) {
        if (line !== '.') return void letter.push(line.replace(/^\.\./, '.'))
        const mail = letter.join('\r\n'), head = mail.slice(0, mail.indexOf('\r\n\r\n'))
        mails.push({ from, to: to.join(', '), replyTo: inWords(header(head, 'reply-to')), subject: inWords(header(head, 'subject')), text: textOf(mail) })
        letter = null
        return void setTimeout(() => say('250 kept'), sink.slow)
      }
      const word = line.slice(0, 4).toUpperCase()
      if (word === 'EHLO') { say('250-sink'); say('250-8BITMIME'); return void say('250 AUTH PLAIN') }
      if (word === 'AUTH') return void say('235 come in')
      if (word === 'MAIL') { from = address(line); to = [] }
      if (word === 'RCPT') to.push(address(line))
      if (word === 'DATA') { letter = []; return void say('354 go on') }
      if (word === 'QUIT') { say('221 bye'); return void socket.end() }
      say('250 yes')
    }
    open.add(socket)
    socket.setEncoding('latin1')
    socket.on('close', () => open.delete(socket)).on('error', () => {})
    socket.on('data', (part: string) => { rest += part; for (let at = rest.indexOf('\r\n'); at >= 0; at = rest.indexOf('\r\n')) { const line = rest.slice(0, at); rest = rest.slice(at + 2); heard(line) } })
    say('220 sink')
  })
  await new Promise<void>((ready, failed) => { server.on('error', failed); server.listen(port, '127.0.0.1', ready) })
  return Object.assign(sink, { port: (server.address() as AddressInfo).port })
}
