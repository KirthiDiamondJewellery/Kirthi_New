import { describe, expect, it } from 'vitest'
import { captions } from '@/lib/captions'

describe('the words of a film', () => {
  it('stay as they are when they come as browsers read them', () => {
    const vtt = 'WEBVTT\n\nNOTE by the transcriber\n\nfirst\n00:01.000 --> 00:04.000 line:80%\nThe wax is cut by hand.\n\n01:00:05.000 --> 01:00:07.500\n<v Setter>Then it is cast.\n'
    expect(captions(vtt)).toEqual({ words: vtt })
  })
  it('are turned into that from the other common kind, whatever the file marks its lines with', () => {
    const srt = '\uFEFF1\r\n00:00:01,000 --> 00:00:04,000\r\nThe wax is cut,\r\nby hand.\r\n\r\n2\r\n00:00:05,000 --> 00:00:07,500\r\nപിന്നെ വാർക്കുന്നു.\r\n'
    expect(captions(srt)).toEqual({ words: 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:04.000\nThe wax is cut,\nby hand.\n\n2\n00:00:05.000 --> 00:00:07.500\nപിന്നെ വാർക്കുന്നു.\n' })
    expect(captions(srt.replaceAll('\r\n', '\r'))).toEqual(captions(srt))
    // A programme that is careless with the ends of its lines, and one that writes the hour with one figure.
    expect(captions(srt.replaceAll('\r\n', '\r\r\n'))).toEqual(captions(srt))
    expect(captions(srt.replace(/00:(\d\d:\d\d,)/g, '0:$1'))).toEqual(captions(srt))
  })
  it.each(['->', '—>', '–>', '→'])('are read when a telephone, or whoever typed them, has written the arrow as %s', (arrow) => {
    const vtt = 'WEBVTT\n\n00:01.000 --> 00:04.000\nThe wax is cut.\n\n00:05.000 --> 00:07.000 line:80%\nThen it is cast, 10 -> 12 hours.\n'
    expect(captions(vtt.replace('--> 00:07', `${arrow} 00:07`))).toEqual({ words: vtt })
  })
  it('are read at once, however long they are, with empty lines between them or without', () => {
    const long = (between: string) => 'WEBVTT\n\n' + Array.from({ length: 50_000 }, (_, i) => `00:01.000 --> 00:04.000\nLine ${i}`).join(between), from = performance.now()
    expect([long('\n'), long('\n\n'), long('\n') + '-'.repeat(100_000)].map((text) => captions(text).problem)).toEqual([undefined, undefined, undefined])
    expect(performance.now() - from).toBeLessThan(10_000)
  })
  it.each([
    ['WEBVTT\n\n00:01.000 --> 00:04.000\nOne.\n\n0:05 --> 00:07.000\nTwo.', /^Line 6 of the captions should have two times.*It says “0:05 --> 00:07\.000”/],
    ['WEBVTT\n\n00:04.000 --> 00:01.000\nOne.', /^Line 3 of the captions: the words end before they begin/],
    ['WEBVTT\n\n00:01.000 -->\nOne.', /^Line 3/],
    ['WEBVTT', /^These are not captions/],
    ['WEBVTT\n\n00:01.000 --> 00:04.000\n', /^These are not captions/],
    ['The wax is cut by hand.', /^These are not captions/],
    // A browser leaves out what stands between two empty lines and has no time.
    ['1\n00:00:01,000 --> 00:00:04,000\nThe wax is cut,\n\nby hand.\n\n2\n00:00:05,000 --> 00:00:07,000\nThen it is cast.', /^Line 5 of the captions: .*no time/],
    ['WEBVTT\n\n00:01.000 --> 00:04.000\nThe wax is cut.\n\n00:05.000 --> 00:07.000\n\nThen it is cast.', /^Line 8 of the captions: .*no time/],
    ['1\n00:00:01,000 --> 00:00:04,000\nCaf\uFFFD', /cannot be read.*UTF-8/],
  ])('%j is refused, with the line that is wrong', (text, why) => expect(captions(text).problem).toMatch(why))
})
