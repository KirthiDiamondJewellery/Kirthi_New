import { Gutter, SetStepNav } from '@payloadcms/ui'
import { notFound } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'
import { isEditorOrOwner } from '@/access'
import { LookFor } from './LookFor'

/** The page “Look for a person”. Payload opens a page beneath a list to everybody who may sign in, and this one is only for those who answer customers. */
export function Look({ initPageResult: { req } }: AdminViewServerProps) {
  if (!isEditorOrOwner({ req })) notFound()
  return (
    <Gutter className="kd-look">
      <SetStepNav nav={[{ label: 'Enquiries', url: '/admin/collections/enquiries' }, { label: 'Look for a person' }]} />
      <h1>Look for a person</h1>
      <p>For when somebody asks what the house holds about them. The site looks in every list of this admin, from the requests to the record of changes, and also in drafts, earlier versions and the trash.</p>
      <LookFor />
    </Gutter>
  )
}
export default Look
