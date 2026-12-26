import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { Blocks } from '@/components/Blocks'

const photograph = (id: number) => ({ id, url: `/api/media/file/${id}.webp`, mimeType: 'image/webp', alt: `Photograph ${id}`, caption: `From the library ${id}`, width: 1200, height: 1600 })
it.each(['grid', 'swipe', 'sequence'])('in a gallery of the style “%s” every photograph keeps its words: those that were written there, or else those of the library', async (style) => {
  const seen = renderToStaticMarkup(await Blocks({ blocks: [{ blockType: 'gallery', style, items: [{ id: 'a', item: photograph(1), caption: 'On the third day', credit: 'Test Studio' }, { id: 'b', item: photograph(2) }] }] }))
  for (const words of ['On the third day', 'Test Studio', 'From the library 2']) expect(seen).toContain(words)
  expect(seen).not.toContain('From the library 1')
})
