import { rm } from 'node:fs/promises'
import path from 'node:path'
import type { CollectionAfterDeleteHook } from 'payload'

/**
 * The site keeps a copy of every picture for each width a screen has asked for, and our own server goes on giving these out
 * after the picture is gone. So they are thrown away with it, and made again when they are next asked for.
 * A host that keeps the copies elsewhere lets them run out by itself: next.config.ts says after how long.
 */
export const forgetCopies: CollectionAfterDeleteHook = async ({ doc }) => {
  for (const build of ['.next', '.next/dev']) await rm(path.join(/* turbopackIgnore: true */ process.cwd(), build, 'cache', 'images'), { recursive: true, force: true }).catch(() => undefined)
  return doc
}
