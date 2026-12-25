import { APIError, type CollectionBeforeOperationHook } from 'payload'

export const MB = 1024 * 1024
/** The largest files, in MB. A phone's photograph has 3 to 12, a minute of its film about 100. */
export const LIMITS = { photograph: 40, film: 500, paper: 15 }

export const uploadLimit = (kindOf: (mimetype: string) => keyof typeof LIMITS): CollectionBeforeOperationHook => ({ args, operation, req }) => {
  if (req.file && ['create', 'update', 'updateByID'].includes(operation)) {
    const kind = kindOf(req.file.mimetype)
    if (req.file.size > LIMITS[kind] * MB) throw new APIError(`This ${kind} has ${Math.ceil(req.file.size / MB)} MB. The largest that can be uploaded has ${LIMITS[kind]} MB.`, 413, undefined, true)
  }
  return args
}
