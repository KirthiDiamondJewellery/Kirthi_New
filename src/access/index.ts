import type { Access, FieldAccess, PayloadRequest, Where } from 'payload'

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
/** Notes meant for staff. Never sent to a visitor, whatever they ask the API for. */
export const staffField: FieldAccess = ({ req }) => Boolean(req.user)
/** Visitors can load only media that is complete and so allowed on the site. */
export const readyOrStaff: Access = ({ req }) => (req.user ? true : { readyToPublish: { equals: true } })

/** Outside the house, a testimonial exists only once the person has agreed, and a press mention only with its link. */
const mayBeQuoted: Where = { or: [{ and: [{ kind: { not_equals: 'press' } }, { consentConfirmed: { equals: true } }] }, { and: [{ kind: { equals: 'press' } }, { link: { like: 'http' } }] }] }
export const quotedOrStaff: Access = ({ req }) => (req.user ? true : mayBeQuoted)
/** Consent forms carry names, addresses and signatures: for the owner and editors. Contributors work with certificates. */
export const papersFor: Access = ({ req }) => (['owner', 'editor'].includes(roleOf(req) ?? '') ? true : req.user ? { kind: { equals: 'Certificate' } } : false)

/** Standard rules for a content type with drafts. Contributors may draft; publishing is checked in publishRules. */
export const contentAccess = { read: publishedOrStaff, create: isStaff, update: isStaff, delete: isEditorOrOwner, readVersions: isStaff }
/** Standard rules for small reference lists that have no drafts. */
export const listAccess = { read: anyone, create: isEditorOrOwner, update: isEditorOrOwner, delete: isEditorOrOwner }
