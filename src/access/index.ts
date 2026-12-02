import type { Access, FieldAccess, PayloadRequest } from 'payload'

export type Role = 'owner' | 'editor' | 'contributor'
export const roleOf = (req: PayloadRequest): Role | null => (req.user as { role?: Role } | null)?.role ?? null

export const anyone: Access = () => true
export const nobody: Access = () => false
export const isStaff: Access = ({ req }) => Boolean(req.user)
export const isOwner: Access = ({ req }) => roleOf(req) === 'owner'
export const isEditorOrOwner: Access = ({ req }) => ['owner', 'editor'].includes(roleOf(req) ?? '')
/** Visitors see published documents only; staff see drafts too. */
export const publishedOrStaff: Access = ({ req }) => (req.user ? true : { _status: { equals: 'published' } })
export const ownerField: FieldAccess = ({ req }) => roleOf(req) === 'owner'

/** Standard rules for a content type with drafts. Contributors may draft; publishing is checked in publishRules. */
export const contentAccess = { read: publishedOrStaff, create: isStaff, update: isStaff, delete: isEditorOrOwner, readVersions: isStaff }
/** Standard rules for small reference lists that have no drafts. */
export const listAccess = { read: anyone, create: isEditorOrOwner, update: isEditorOrOwner, delete: isEditorOrOwner }
