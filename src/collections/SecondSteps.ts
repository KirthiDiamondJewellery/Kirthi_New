import type { CollectionConfig } from 'payload'
import { nobody } from '@/access'

/**
 * What the second step at sign-in is looked at with, one entry for each account that has set it up (src/lib/secondStep.ts).
 * Nobody can read it, the owner neither, and no address leads to it. Every box is hidden besides, so that no other part of
 * the site hands it out by mistake.
 */
export const SecondSteps: CollectionConfig = {
  slug: 'second-steps', admin: { hidden: true }, endpoints: false, graphQL: false, lockDocuments: false,
  access: { read: nobody, create: nobody, update: nobody, delete: nobody },
  fields: [
    // Only the number of the account: a link to it would have to be taken care of whenever somebody leaves.
    { name: 'account', type: 'number', required: true, unique: true, hidden: true },
    // The key of the phone, closed with the key of the site.
    { name: 'sealed', type: 'text', required: true, hidden: true },
    // The half minute of the last code that counted.
    { name: 'last', type: 'number', required: true, hidden: true },
    // The spare codes that are left, as sums from which nobody can work them out.
    { name: 'spares', type: 'json', required: true, hidden: true },
    // The passes that have been used, until they would have ended anyway.
    { name: 'passes', type: 'json', hidden: true },
    // Wrong codes in a row, and how long whoever typed them has to wait.
    { name: 'wrong', type: 'json', hidden: true },
  ],
}
