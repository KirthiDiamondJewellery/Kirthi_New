/** From which kind of device somebody came, for the record of changes. What a browser says about itself would tell one phone from another, so it is not kept. */
const KINDS: [RegExp, string][] = [
  [/iPhone|iPod/, 'an iPhone'], [/iPad/, 'an iPad'], [/Android.*Mobile/, 'a phone with Android'], [/Android/, 'a tablet with Android'], [/Windows/, 'a computer with Windows'],
  // An iPad calls itself a Mac unless somebody has told it not to.
  [/CrOS/, 'a Chromebook'], [/Macintosh/, 'a Mac or an iPad'], [/Linux/, 'a computer with Linux'],
]
export const deviceInWords = (browser?: string | null) => KINDS.find(([says]) => says.test(browser ?? ''))?.[1] ?? 'an unknown kind of device'
