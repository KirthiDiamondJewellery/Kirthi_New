import type { UploadFieldSingleValidation } from 'payload'
import { upload } from 'payload/shared'

/** What stands beneath a box when the entry in it does not belong there. Payload itself would only name the number of that entry. */
export const orSay = (words: string): UploadFieldSingleValidation => async (value, options) => {
  const found = await upload(value, options)
  return value && found !== true ? words : found
}
