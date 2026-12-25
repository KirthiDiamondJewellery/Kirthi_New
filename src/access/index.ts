import type { Access, FieldAccess, PayloadRequest } from 'payload'

/**
 * The pages read the content on the server and say what may be said. Nothing else is given out: every list, record and
 * setting is closed to visitors, whatever they ask the API for.
 */
export type Role = 'owner' | 'editor' | 'contributor'
export const roleOf = (req: PayloadRequest): Role | null => (req.user as { role?: Role } | null)?.role ?? null

export const nobody: Access = () => false
export const isStaff: Access = ({ req }) => Boolean(req.user)
export const isOwner: Access = ({ req }) => roleOf(req) === 'owner'
export const isEditorOrOwner: Access = ({ req }) => ['owner', 'editor'].includes(roleOf(req) ?? '')
export const ownerField: FieldAccess = ({ req }) => roleOf(req) === 'owner'
/** Notes meant for staff. */
export const staffField: FieldAccess = ({ req }) => Boolean(req.user)
/** A visitor may load the file of a finished photograph or film, never the record about it. */
export const fileOrStaff: Access = ({ req, isReadingStaticFile }) => (req.user ? true : isReadingStaticFile ? { readyToPublish: { equals: true } } : false)
/** Consent forms carry names, addresses and signatures: for the owner and editors. Contributors work with certificates. */
export const papersFor: Access = ({ req }) => (['owner', 'editor'].includes(roleOf(req) ?? '') ? true : req.user ? { kind: { equals: 'Certificate' } } : false)

/** Contributors write drafts. Asked whether they may publish, the answer is no, so the admin does not offer them the buttons. */
const draftsOrMore: Access = ({ req, data }) => Boolean(req.user) && !(roleOf(req) === 'contributor' && (data as { _status?: string } | undefined)?._status === 'published')
/** Standard rules for a content type with drafts. */
export const contentAccess = { read: isStaff, create: draftsOrMore, update: draftsOrMore, delete: isEditorOrOwner, readVersions: isStaff }
/** Standard rules for small reference lists that have no drafts. */
export const listAccess = { read: isStaff, create: isEditorOrOwner, update: isEditorOrOwner, delete: isEditorOrOwner }
