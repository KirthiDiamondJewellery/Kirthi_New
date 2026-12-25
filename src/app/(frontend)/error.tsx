'use client'

import { Broken } from '@/components/Broken'

// "retry" asks the server again; "reset" would only draw the same fault once more.
export default function ErrorPage({ retry }: { retry: () => void }) {
  return <Broken retry={retry} />
}
