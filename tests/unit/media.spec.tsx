import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { alone, drawn, Media } from '@/components/Media'

const photo = (width: number, height: number) => ({ id: 1, url: '/api/media/file/ring.webp', alt: 'A ring', width, height, mimeType: 'image/webp' })
const asked = (width: number, height: number, sizes?: string, ratio?: string) => renderToStaticMarkup(<Media media={photo(width, height)} ratio={ratio} sizes={sizes} />).match(/sizes="([^"]*)"/)![1]

describe('how wide a photograph is asked for', () => {
  it('is its share of the room it stands in, and no more than the window is high', () => {
    expect(drawn('column')).toBe('(min-width: 900px) min(64vw, 972px), 100vw')
    expect(drawn('page', { share: 1 / 3, phone: 45 })).toBe('(min-width: 900px) min(29vw, 453px), 45vw')
    expect(drawn('page', { share: 0.55, tablet: 52 })).toBe('(min-width: 900px) min(48vw, 748px), (min-width: 600px) 52vw, 100vw')
    expect(drawn('window')).toBe('(min-width: 900px) 100vw, 100vw')
    expect(alone(photo(1600, 2000))).toBe('(min-width: 900px) min(64vw, 972px, 69vh), 100vw')
    expect(asked(1600, 2400)).toBe('(min-width: 900px) min(64vw, 972px), 100vw')
  })
  it('is more in a frame that cuts its sides off, and only on a phone no more than a fifth', () => {
    expect(asked(1600, 2400, drawn('column'), '4 / 5')).toBe('(min-width: 900px) min(64vw, 972px), 100vw')
    expect(asked(2400, 1600, drawn('column', { tablet: 50 }), '1')).toBe('(min-width: 900px) min(96vw, 1458px), (min-width: 600px) 75vw, 120vw')
    expect(asked(2400, 1600, drawn('column', { high: 84 }), '1.000')).toBe('(min-width: 900px) min(96vw, 1458px, 126vh), (min-width: 600px) 150vw, 120vw')
    expect(asked(2400, 1600, '160px', '1')).toBe('(min-width: 600px) 240px, 192px')
    expect(asked(2200, 2000, drawn('column', { phone: 50 }), '1')).toBe('(min-width: 900px) min(70vw, 1069px), 55vw')
  })
})
