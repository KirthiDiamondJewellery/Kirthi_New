import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Media } from '@/components/Media'

const photo = (width: number, height: number) => ({ id: 1, url: '/api/media/file/ring.webp', alt: 'A ring', width, height, mimeType: 'image/webp' })
const asked = (width: number, height: number, ratio?: string, sizes?: string) => renderToStaticMarkup(<Media media={photo(width, height)} ratio={ratio} sizes={sizes} />).match(/sizes="([^"]*)"/)![1]

describe('how wide a photograph is asked for', () => {
  it('is the width of its place, as long as nothing is cut off at its sides', () => {
    expect(asked(1600, 2400)).toBe('(min-width: 900px) 50vw, 100vw')
    expect(asked(1600, 2400, '4 / 5')).toBe('(min-width: 900px) 50vw, 100vw')
    expect(asked(2400, 1600, undefined, 'min(1050px, 100vw)')).toBe('min(1050px, 100vw)')
  })
  it('is more in a frame that cuts its sides off, and on a phone only a little more', () => {
    expect(asked(2400, 1600, '4 / 5')).toBe('(min-width: 900px) 94vw, 120vw')
    expect(asked(2400, 1600, '1', '160px')).toBe('192px')
    expect(asked(2400, 1600, '1.25', '(min-width: 900px) 33vw, 72vw')).toBe('(min-width: 900px) 40vw, 86vw')
  })
})
