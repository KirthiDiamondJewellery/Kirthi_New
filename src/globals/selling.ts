import type { Field, GlobalConfig, NumberFieldSingleValidation, TextFieldManyValidation, TextFieldSingleValidation } from 'payload'
import { isOwner, isStaff } from '@/access'
import { whole } from '@/fields'
import { opensComplete, restoresComplete } from '@/hooks/openShop'
import { globalPublishRules, globalRestoreRules } from '@/hooks/publishRules'
import { phoneProblem } from '@/lib/contact'
import { sellingProof, sellingRun } from '@/lib/orders/staffEndpoints'
import { FORMS, SELLER_PAGES } from '@/lib/selling'

const row = (...fields: Field[]): Field => ({ type: 'row', fields })
/** A figure the shop cannot do without. The box is never empty: whoever empties it is asked for a number. */
const figure = (name: string, label: string, defaultValue: number, [min, max]: [number, number?], description?: string): Field =>
  ({ name, label, type: 'number', required: true, defaultValue, min, max, admin: { description }, validate: ((v, o) => whole(min, max)(v ?? NaN, o)) as NumberFieldSingleValidation })
const policies = SELLER_PAGES.map(({ field, name }): Field => ({ name: field, label: name, type: 'relationship', relationTo: 'policies' }))
const day = (name: string, label: string, description?: string): Field => ({ name, label, type: 'date', admin: { description } })
const text = (name: string, label: string, description?: string): Field => ({ name, label, type: 'text', admin: { description } })
const phone = (name: string, label: string): Field => ({ name, label, type: 'text', validate: phoneProblem })

/** The fifteen signs of a GSTIN: State, PAN, a count, Z, and a check. */
const isGstin: TextFieldSingleValidation = (v) => !v || /^\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(v) || 'A GSTIN has fifteen signs: two digits for the State, the PAN, one sign, a Z and one more. Please check it.'
const eachAnAddress: TextFieldManyValidation = (v) => { if (v && !Array.isArray(v)) return 'Please enter each address by itself.'; const odd = (v ?? []).find((a) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a)); return !odd || `“${odd}” is not an e-mail address.` }

/** Whether pieces can be bought online, who sells them, and on what conditions. What is missing before it may open: src/lib/selling.ts. */
export const Selling: GlobalConfig = {
  slug: 'selling', label: 'Selling online',
  admin: { group: 'Settings', description: 'Whether pieces can be bought on the site, and how. While it is closed, visitors can ask about a piece as before.', components: { views: { edit: { check: { path: '/check', Component: '@/components/admin/SellingPanel#SellingCheck', tab: { label: 'Check', href: '/check' } } } } } },
  access: { read: isStaff, update: isOwner }, versions: { max: 50 },
  hooks: { beforeOperation: [globalRestoreRules, restoresComplete], beforeChange: [globalPublishRules, opensComplete] },
  endpoints: [{ path: '/proof', method: 'post', handler: sellingProof }, { path: '/run', method: 'post', handler: sellingRun }],
  fields: [{ type: 'tabs', tabs: [
    { label: 'Open or closed', fields: [
      { name: 'panel', type: 'ui', admin: { components: { Field: '@/components/admin/SellingPanel#SellingPanel' } } },
      { name: 'on', label: 'Online buying is open', type: 'checkbox', defaultValue: false },
      { name: 'alertsTo', label: 'New orders and alarms go to', type: 'text', hasMany: true, validate: eachAnAddress, admin: { placeholder: 'Type an address, then press Enter', description: 'One address for each person who has to know. The boutique that has the piece gets the mail about a new order as well, at its address for enquiries. Empty: the address in the site settings.' } },
    ] },
    { label: 'Who sells', description: 'Stands on the page “Who you buy from”, beside every order and on its receipt. Who answers complaints is written in the site settings, because it also stands at the foot of every mail.', fields: [
      text('legalName', 'Legal name, exactly as registered'),
      row({ name: 'businessForm', label: 'Form of business', type: 'select', options: [...FORMS] }, { ...text('companyNumber', 'Company number', 'Of the LLP or the company.'), admin: { condition: (d) => ['llp', 'company'].includes(d?.businessForm) } } as Field),
      { name: 'headOffice', label: 'Address of the head office', type: 'textarea' },
      row({ ...text('gstin', 'GSTIN'), validate: isGstin, hooks: { beforeValidate: [({ value }) => (value ? String(value).replace(/\s/g, '').toUpperCase() : value)] } } as Field, text('bisNumber', 'Hallmarking registration number', 'Shown if it is filled in.')),
      row({ name: 'customerEmail', label: 'E-mail for customers', type: 'email', admin: { description: 'Empty: the address in the site settings.' } }, phone('mobile', 'Mobile number for customers'), phone('landline', 'Landline for customers')),
      day('helplineSince', 'Partner of the National Consumer Helpline since'),
    ] },
    { label: 'Pages', description: 'The pages that say what applies when somebody buys. The first five have to be published before online buying can open.', fields: [
      row(...policies.slice(0, 2)), row(...policies.slice(2, 4)), row(...policies.slice(4)),
    ] },
    { label: 'Paying', fields: [
      row(figure('payMinutes', 'Minutes to pay', 30, [16, 120], 'Razorpay ends no link sooner than 15 minutes after it is made.'), figure('clientHours', 'Hours a piece is held for a client', 72, [1, 336], 'After that the first screen asks whether it is still there.')),
      row(figure('maxOnline', 'Largest amount payable through Razorpay (Rs)', 500000, [1], 'Raise it only when Razorpay has raised yours.'), figure('upiLimit', 'UPI is mentioned up to (Rs)', 100000, [1])),
      { name: 'paymentNote', label: 'A sentence beside the ways to pay', type: 'textarea' },
      { name: 'bankDetails', label: 'Account for bank transfers', type: 'textarea', admin: { description: 'As the buyer reads it, on the page of an order alone. Empty: a bank transfer is not offered.' } },
      figure('refundDays', 'Working days a buyer’s bank needs to show a refund', 10, [1, 30]),
    ] },
    { label: 'Sending', description: 'While one of the four boxes about the courier is empty, pieces can only be collected, and nothing on the site speaks of a courier.', fields: [
      figure('deliveryDays', 'Days from payment to delivery', 14, [1, 120], 'A piece can have its own.'),
      row(text('courierName', 'Courier for jewellery'), text('courierContract', 'Number of the contract')), row({ name: 'courierLimit', label: 'Insured up to, for one parcel (Rs)', type: 'number', validate: whole(1), admin: { description: 'A dearer piece is always collected.' } }, text('courierInsurer', 'Insured by')),
      row(figure('courierMissing', 'Days after which a parcel counts as missing', 7, [1, 60]), figure('courierClaim', 'Last day for a claim, counted from handing over', 18, [1, 365])),
    ] },
    { label: 'Yearly check', description: 'Once a year somebody who did not design the pages looks whether anything on them misleads a buyer. The owner signs the result. It is valid for one year.', fields: [
      row(day('checkFrom', 'Checked from'), day('checkTo', 'Checked to'), text('checkedBy', 'Checked by', 'Not the person who designed the pages.')),
      row(day('checkFixed', 'All points were put right by'), day('signedOn', 'Signed on'), text('signedBy', 'Signed by')),
    ] },
    { label: 'Rarely changed', fields: [
      figure('keepUnpaidDays', 'Days an unpaid order is kept', 7, [7]),
      figure('keepPanDays', 'Days after delivery until a PAN is deleted here', 30, [1, 90], 'At the latest 90 days after sending.'),
      { name: 'enquiryMonths', label: 'Months an enquiry is kept after the last change', type: 'number', min: 12, max: 120, validate: whole(12, 120), admin: { description: 'Recommended: 13. From then on the site deletes older ones by itself, and every form for enquiries says how long they are kept. Empty: they stay until the owner deletes them, and the forms say nothing about it. Online buying cannot open without it.' } },
      row({ name: 'mailProvenAt', label: 'A test mail arrived', type: 'date', access: { update: () => false }, admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' }, description: 'Written by the site. The test mail is sent on the tab “Check”.' } }, { name: 'mailProvenFor', type: 'text', access: { update: () => false }, admin: { hidden: true } }),
    ] },
  ] }],
}
