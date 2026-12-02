import type { CollectionConfig } from 'payload'
import { isOwner, ownerField, roleOf } from '@/access'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { useAsTitle: 'email', group: 'Settings', description: 'People who can sign in. The owner manages this list.' },
  auth: { maxLoginAttempts: 5, lockTime: 15 * 60 * 1000, tokenExpiration: 60 * 60 * 8 },
  access: {
    read: ({ req }) => (roleOf(req) === 'owner' ? true : req.user ? { id: { equals: req.user.id } } : false),
    create: isOwner,
    update: ({ req }) => (roleOf(req) === 'owner' ? true : req.user ? { id: { equals: req.user.id } } : false),
    delete: isOwner,
    admin: ({ req }) => Boolean(req.user),
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        // The very first account is the owner's. After that, only the owner sets roles.
        if (operation === 'create') {
          const { totalDocs } = await req.payload.count({ collection: 'users', req, overrideAccess: true })
          if (totalDocs === 0) data.role = 'owner'
        }
        return data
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
