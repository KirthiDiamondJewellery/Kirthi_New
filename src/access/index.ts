import type { Access, FieldAccess, PayloadRequest, Where } from 'payload'
import { dayBegins } from '@/lib/india'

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
export const editorField: FieldAccess = ({ req }) => ['owner', 'editor'].includes(roleOf(req) ?? '')
/** Notes meant for staff. */
export const staffField: FieldAccess = ({ req }) => Boolean(req.user)
/** A visitor may load the file of a finished photograph or film while the right to use it, and its original, lasts, never the record about it. */
export const openFiles = (): Where => ({ and: [
  { readyToPublish: { equals: true } },
  ...['rightsExpire', 'originalExpires'].map((day) => ({ or: [{ [day]: { exists: false } }, { [day]: { greater_than_equal: dayBegins(new Date()) } }] })),
] })
export const fileOrStaff: Access = ({ req, isReadingStaticFile }) => (req.user ? true : isReadingStaticFile ? openFiles() : false)
/** Consent forms carry names, addresses and signatures: for the owner and editors. Contributors work with certificates. */
export const papersFor: Access = ({ req }) => (['owner', 'editor'].includes(roleOf(req) ?? '') ? true : req.user ? { kind: { equals: 'Certificate' } } : false)

/**
 * Contributors write drafts. Asked whether they may publish, the answer is no, so the admin does not offer them the
 * buttons. An entry is a draft when it is called one, or when nothing is said about it: any other word is refused too.
 */
const draftsOrMore: Access = ({ req, data }) => Boolean(req.user) && (roleOf(req) !== 'contributor' || [undefined, 'draft'].includes((data as { _status?: string } | undefined)?._status))
/** Standard rules for a content type with drafts. */
export const contentAccess = { read: isStaff, create: draftsOrMore, update: draftsOrMore, delete: isEditorOrOwner, readVersions: isStaff }
/** Standard rules for small reference lists that have no drafts. */
export const listAccess = { read: isStaff, create: isEditorOrOwner, update: isEditorOrOwner, delete: isEditorOrOwner }
