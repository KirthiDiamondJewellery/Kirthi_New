/** The smallest paper that the site takes and that a viewer opens: one empty page. The words stand in a note that no viewer shows. */
export function paper(words: string) {
  const head = `%PDF-1.4\n% ${words}\n`, parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 400]>>'].map((p, i) => `${i + 1} 0 obj${p}endobj\n`)
  const at = (n: number) => head.length + parts.slice(0, n).join('').length
  return Buffer.from(`${head}${parts.join('')}xref\n0 4\n0000000000 65535 f \n${parts.map((_, i) => `${String(at(i)).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 4/Root 1 0 R>>\nstartxref\n${at(3)}\n%%EOF\n`)
}
