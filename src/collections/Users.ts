import { APIError, type CollectionConfig, type PayloadRequest } from 'payload'
import { isOwner, ownerField, roleOf } from '@/access'

const refuse = (message: string, status = 400) => { throw new APIError(message, status, undefined, true) }
/** Without an owner nobody could add or remove people any more. */
const keepAnOwner = async (req: PayloadRequest, id: number | string) => {
  const others = await req.payload.count({ collection: 'users', where: { and: [{ role: { equals: 'owner' } }, { id: { not_equals: id } }] }, req, overrideAccess: true })
  if (!others.totalDocs) refuse('This is the only owner. Make somebody else an owner first.')
}

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { useAsTitle: 'email', group: 'Settings', description: 'People who can sign in. The owner manages this list.' },
  auth: {
    maxLoginAttempts: 5, lockTime: 15 * 60 * 1000, tokenExpiration: 60 * 60 * 8,
    // On the real site the browser sends the sign-in only over a safe connection.
    cookies: { sameSite: 'Lax', secure: (process.env.NEXT_PUBLIC_SITE_URL || '').startsWith('https://') },
  },
  access: {
    read: ({ req }) => (roleOf(req) === 'owner' ? true : req.user ? { id: { equals: req.user.id } } : false),
    create: isOwner,
    update: ({ req }) => (roleOf(req) === 'owner' ? true : req.user ? { id: { equals: req.user.id } } : false),
    delete: isOwner,
    admin: ({ req }) => Boolean(req.user),
  },
  hooks: {
    beforeOperation: [
      // Every way in which a password is set passes here: a new person, a change, and the link for a lost one.
      ({ args, operation }) => {
        const password = ['create', 'update', 'updateByID', 'resetPassword'].includes(operation) ? (args as { data?: { password?: unknown } }).data?.password : undefined
        if (typeof password === 'string' && password.length < 12) refuse('A password needs at least 12 characters. Three or four words are easy to keep in mind.')
        if (typeof password === 'string' && /kirthi/i.test(password)) refuse('A password must not hold the name of the house: it is the first thing a stranger tries.')
        return args
      },
    ],
    beforeChange: [
      async ({ data, operation, originalDoc, req }) => {
        // The very first account is the owner's. After that, only the owner sets roles.
        if (operation === 'create' && (await req.payload.count({ collection: 'users', req, overrideAccess: true })).totalDocs === 0) {
          // On the real site nobody can take it by coming first: it is made with "pnpm owner:link".
          if (process.env.NODE_ENV === 'production' && req.payloadAPI !== 'local') refuse('The first account is not made here. The person who sets up the site sends the owner a link.', 403)
          data.role = 'owner'
        }
        if (operation === 'update' && originalDoc?.role === 'owner' && data.role && data.role !== 'owner') await keepAnOwner(req, originalDoc.id)
        return data
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const doc = await req.payload.findByID({ collection: 'users', id, depth: 0, disableErrors: true, req, overrideAccess: true })
        if (doc?.role === 'owner') await keepAnOwner(req, id)
      },
    ],
  },
  fields: [
    { name: 'name', type: 'text' },
    {
      name: 'role', type: 'select', required: true, defaultValue: 'contributor', saveToJWT: true,
      options: [{ label: 'Owner: everything', value: 'owner' }, { label: 'Editor: writes and publishes', value: 'editor' }, { label: 'Contributor: writes drafts', value: 'contributor' }],
      access: { create: ownerField, update: ownerField },
    },
  ],
}
