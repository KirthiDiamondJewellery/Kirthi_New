import type { Field, TextField, TextFieldSingleValidation } from 'payload'
import { text } from 'payload/shared'
import { isAddress, isWeb, NO_ADDRESS, tidyLink } from '@/lib/links'

type Options = { label?: string; required?: boolean; description?: string; condition?: (data: unknown, siblings: Record<string, unknown>) => boolean }

const tidy = ({ value }: { value?: unknown }) => (typeof value === 'string' ? tidyLink(value) : value)
const judge = (outside = false): TextFieldSingleValidation => (value, options) => {
  const to = tidyLink(value)
  if (!to) return text(value, options as never)
  if (outside) return isWeb(to) || 'This leads to another website. Write its full address, starting with https://.'
  return isAddress(to) || NO_ADDRESS
}
const NOTE = { Description: '@/components/admin/LeadsTo#LeadsTo' }

/** A box for a link, to a page of this site or anywhere else. It is put into one form when it is saved, and says beneath it where it leads. */
export const linkTo = (name: string, { label, required, description, condition }: Options = {}): Field =>
  ({ name, label, type: 'text', required, hooks: { beforeValidate: [tidy] }, validate: judge(), admin: { description, condition: condition as never, components: NOTE } })
/** A box for the address of another website. */
export const webLink = (name: string, { label, required, description }: Options = {}): Field =>
  ({ name, label, type: 'text', required, hooks: { beforeValidate: [tidy] }, validate: judge(true), admin: { description } })

/** The same for a link in a running text. The editor's own rule would write a slash in an address it does not know as %2F. */
export const linkInText = (field: Field): Field => {
  const own = field as TextField, ours = judge()
  return { ...own, hooks: { beforeValidate: [tidy], beforeChange: [tidy] }, validate: ((value: never, options: { siblingData?: { linkType?: string } }) => options?.siblingData?.linkType === 'internal' || ours(value, options as never)) as never, admin: { ...own.admin, components: NOTE } } as Field
}
