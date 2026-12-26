import type { UploadFieldSingleValidation } from 'payload'
import { upload } from 'payload/shared'

/** What stands beneath a box when the entry in it does not belong there. Payload itself would only name the number of that entry. */
export const orSay = (words: string): UploadFieldSingleValidation => async (value, options) => {
  const found = await upload(value, options)
  return value && found !== true ? words : found
}

/** A player shows nothing but a film, and before it plays nothing but a photograph. So the box for the one does not take the other. */
export const FILM = { filterOptions: { mimeType: { contains: 'video/' } }, validate: orSay('This is a photograph. Please choose a film here.') }
export const STILL = { filterOptions: { mimeType: { contains: 'image/' } }, validate: orSay('This is a film. Please choose a photograph here.') }
