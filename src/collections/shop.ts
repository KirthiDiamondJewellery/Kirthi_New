import type { CollectionConfig, Field, TextFieldSingleValidation, TextareaFieldValidation } from 'payload'
import { textarea } from 'payload/shared'
import { isEditorOrOwner, nobody } from '@/access'
import { complaintChanged, newComplaint } from '@/lib/complaints'
import { orderStep } from '@/lib/orders/staffEndpoints'
import { noteOpened } from '@/lib/record'
import { STATES } from '@/lib/states'

/**
 * Online buying keeps three lists. An order is one claim on one piece: by a buyer on the
 * site, or by the house in a boutique. Only the site's own steps write it, and always together with its line in the trail
 * (`together` in src/lib/orders/rules.ts). All its money is counted in whole paise. The types: src/lib/orders/contract.ts.
 */
type More = Record<string, unknown>
const field = (type: string) => (name: string, label: string, more: More = {}) => ({ name, label, type, ...more }) as unknown as Field
const text = field('text'), long = field('textarea'), day = field('date'), tick = field('checkbox'), number = field('number')
const moment = (name: string, label: string, more: More = {}) => day(name, label, { admin: { date: { pickerAppearance: 'dayAndTime' } }, ...more })
const paise = (name: string, label: string, more?: More) => number(name, `${label} (paise)`, more)
const to = (name: string, label: string, relationTo: string, more?: More) => field('relationship')(name, label, { relationTo, ...more })
const choice = (name: string, label: string, options: [value: string, label: string][], more?: More) => field('select')(name, label, { options: options.map(([value, said]) => ({ value, label: said })), ...more })
/** What is kept as it was, with the type it has in src/lib/orders/contract.ts. */
const kept = (name: string, label: string, type: string) => field('json')(name, label, { typescriptSchema: [() => ({ tsType: `import('./lib/orders/contract').${type} | null` })] })
/** Neither the data interface nor the admin gives these out. Only the site's own code reads them, and says so (`showHiddenFields`). */
const SECRET: More = { hidden: true, access: { read: () => false } }

const row = (...fields: Field[]): Field => ({ type: 'row', fields })
/** Contributors look after texts. Who has bought what is not for them. */
const hidden = ({ user }: { user: unknown }) => (user as { role?: string } | null)?.role === 'contributor'
const written = { read: isEditorOrOwner, create: nobody, update: nobody, delete: nobody }

export const Orders: CollectionConfig = {
  slug: 'orders',
  labels: { singular: 'Order', plural: 'Orders' },
  admin: {
    // The piece comes first, because the first column is the link and most rows have no number: only what was paid gets one.
    useAsTitle: 'title', group: 'Enquiries', hidden, defaultColumns: ['title', 'number', 'state', 'needed', 'promisedBy'], listSearchableFields: ['number', 'reference', 'paymentId', 'phoneClean', 'buyerPhone', 'buyerName'],
    description: 'Every order on the site, and every piece that is held for a client or was sold in a boutique. Open one to see what to do next.',
    components: { views: { edit: { root: { Component: '@/components/admin/OrderView#OrderView' } } } },
  },
  access: written, disableDuplicate: true, hooks: { afterOperation: [noteOpened] },
  endpoints: [{ path: '/:id/step', method: 'post', handler: orderStep }],
  fields: [
    { name: 'needed', label: 'What is needed', type: 'ui', admin: { components: { Field: '@/components/admin/Nothing#Nothing', Cell: '@/components/admin/OrderView#OrderNeedsCell' } } },
    text('title', 'Order'),
    choice('mode', 'Trial or real', [['test', 'Trial'], ['live', 'Real']], { required: true }),
    choice('state', 'State', [['awaiting', 'Waiting for payment'], ['expired', 'Time run out'], ['cancelled', 'Cancelled'], ['paid', 'Paid'], ['making', 'Being made'], ['sent', 'Sent, or ready to collect'], ['delivered', 'Delivered, or collected'], ['returned', 'Taken back, or did not arrive'],
      ['held', 'Held for a client'], ['sold', 'Sold in the boutique'], ['released', 'Free again']], { required: true, index: true }),
    text('reference', 'Reference', { required: true, unique: true }),
    text('number', 'Number', { unique: true }),
    text('token', 'Address of its page', { required: true, unique: true, ...SECRET }),
    text('sender', 'Connection', { index: true, ...SECRET }),
    to('cameFrom', 'Began as', 'orders'),
    // The piece
    to('piece', 'Piece', 'pieces'),
    tick('madeToOrder', 'Made to order', { defaultValue: false }),
    text('holdsPiece', 'Holds the piece', { unique: true, ...SECRET }),
    moment('holdUntil', 'Held until'), moment('payBy', 'To be paid by'),
    number('moreTime', 'More time given', { defaultValue: 0 }),
    kept('pieceCopy', 'The piece as it was', 'PieceCopy'), kept('priceCopy', 'The price as it was', 'PriceCopy'),
    paise('amount', 'Amount'),
    tick('needsPan', 'Needs a PAN'),
    text('huid', 'HUID'),
    // The buyer
    text('buyerName', 'Buyer'), text('buyerEmail', 'E-mail'), text('buyerPhone', 'Phone as typed'), text('phoneClean', 'Phone', { index: true }), text('reach', 'When to reach the buyer'),
    choice('delivery', 'How it is received', [['courier', 'By courier'], ['collect', 'Collected at a boutique']]),
    to('collectAt', 'Collected at', 'boutiques'), text('otherCollects', 'Somebody else may collect it'),
    text('addressLine', 'House or flat, and street'), text('locality', 'Area or locality'), text('landmark', 'Landmark'), text('pin', 'PIN code'), text('town', 'Town or city'),
    choice('stateCode', 'State or union territory', STATES.map(({ code, name }) => [code, name])),
    text('ownAddress', 'The buyer’s own address'),
    text('recipientName', 'Received by'), text('recipientPhone', 'Phone of that person'),
    long('wishes', 'Size and wishes'),
    kept('terms', 'Terms agreed to', 'Terms'),
    // PAN
    text('panSealed', 'PAN', SECRET), text('dobSealed', 'Date of birth', SECRET),
    text('panTail', 'PAN ends in'), text('panName', 'Name on the PAN card'),
    choice('panProof', 'PAN checked by', [['pan', 'PAN checked on the department’s page'], ['form97', 'Form 97 signed'], ['abroad', 'Lives outside India, passport seen']]), day('panProofAt', 'PAN checked on'),
    tick('panWanted', 'The buyer has to give the PAN'),
    // Payment
    text('linkId', 'Payment link', { unique: true }), text('linkUrl', 'Address of the payment link'), text('rzpOrderId', 'Order at Razorpay', { index: true }),
    tick('byTransfer', 'By bank transfer'),
    text('paymentId', 'Payment number', { unique: true }), text('paymentMethod', 'Paid by'), paise('paidAmount', 'Paid'),
    choice('attempt', 'Last look at the payment', [['failed', 'Failed'], ['pending', 'The bank has not answered'], ['taken', 'Taken, not collected'], ['wrong', 'Wrong amount'], ['unknown', 'Not known']]),
    tick('paidLate', 'Paid after the time had ended'),
    moment('askedAt', 'Razorpay was asked'), moment('nextAskAt', 'Razorpay is asked again'),
    choice('settledBy', 'Payment learned from', [['message', 'A message from Razorpay'], ['return', 'The buyer’s return'], ['look', 'The buyer’s look'], ['timer', 'The timer'], ['staff', 'Staff']]),
    // The work
    to('handler', 'Looked after by', 'users'), to('handlerAt', 'In the boutique', 'boutiques'),
    day('promisedFirst', 'First promised by'), day('promisedBy', 'Promised by'),
    long('agreed', 'Agreed'), moment('workToldAt', 'Buyer told that work has begun'),
    moment('packingAt', 'Being packed since'), moment('pieceHereAt', 'Piece seen in the house'),
    text('billNumber', 'Bill number'), day('billDate', 'Date of the bill'), text('courier', 'Courier'), text('tracking', 'Number of the parcel'),
    moment('proofAt', 'Proof of delivery stored'), moment('repairSince', 'In for repair since'),
    day('returnAskedAt', 'Return asked for'), choice('returnWhy', 'Why it comes back', [['mind', 'Change of mind'], ['fault', 'Faulty'], ['different', 'Not as described'], ['late', 'Came after the promised date'], ['lost', 'It did not arrive']]),
    choice('returnWish', 'Wanted instead', [['repair', 'Repair'], ['replace', 'Another one'], ['money', 'The money back']]),
    // Money back
    paise('refundDue', 'To be refunded'), day('refundBy', 'Refund to be started by'),
    paise('refundSeen', 'Gone back, or on its way', { defaultValue: 0 }), paise('refunded', 'Refunded', { defaultValue: 0 }), paise('refundOk', 'Confirmed as a part', { defaultValue: 0 }),
    day('refundStartedAt', 'Refund started'), day('refundedAt', 'Refunded on'), text('refundPaper', 'Refund voucher or credit note'),
    moment('moneyLookedAt', 'Last look at the money'),
    choice('dispute', 'Dispute at the bank', [['open', 'Open'], ['lost', 'Lost'], ['over', 'Over']]), moment('disputeBy', 'Papers for the bank by'),
    // Times
    moment('placedAt', 'Ordered'), moment('paidAt', 'Paid on'), moment('knownAt', 'Payment known'), moment('workBegunAt', 'Work began'), moment('sentAt', 'Sent, or ready'), moment('deliveredAt', 'Delivered'), moment('closedAt', 'Ended'),
  ],
}

/** The trail of every order, what Razorpay has told us, the mails that go out, and the open alarms: four things with one life. */
export const OrderEvents: CollectionConfig = {
  slug: 'order-events',
  labels: { singular: 'Line in the trail', plural: 'Trail of orders' },
  admin: { useAsTitle: 'what', group: 'Enquiries', hidden, defaultColumns: ['at', 'kind', 'what', 'order', 'byWhom', 'doneAt', 'problem'], description: 'What happened to each order, and when. The site writes it. It cannot be changed, and it goes when its order goes.' },
  access: written, disableDuplicate: true,
  fields: [
    to('order', 'Order', 'orders', { index: true }), to('complaint', 'Complaint', 'complaints'),
    moment('at', 'When', { required: true, index: true }),
    choice('kind', 'Kind', [['step', 'Step'], ['message', 'Message from Razorpay'], ['mail', 'Mail'], ['alarm', 'Alarm'], ['shown', 'PAN opened'], ['note', 'Note']], { required: true, index: true }),
    text('what', 'What', { required: true }),
    long('text', 'Reason or note', { admin: { description: 'No names, no numbers of cards or papers.' } }),
    to('by', 'Colleague', 'users'), text('byWhom', 'By'),
    kept('ids', 'Details', 'Ids'),
    text('key', 'Only once', { unique: true }),
    choice('to', 'To', [['buyer', 'The buyer'], ['house', 'The house']]),
    number('tries', 'Tries', { defaultValue: 0 }), moment('dueAt', 'Due', { index: true }), moment('doneAt', 'Done'), text('problem', 'Problem'),
  ],
}

/** What was recorded stays as it was told. Staff write beside it, not over it. */
const recorded: More = { access: { update: () => false } }
const oneOfTwo: TextFieldSingleValidation = (v, { siblingData }) => Boolean(v || (siblingData as { email?: string })?.email) || 'Please give a phone number or an e-mail address, so that the house can answer.'
const answered: TextareaFieldValidation = (v, o) => ((o.siblingData as { state?: string })?.state === 'settled' && !v?.trim() ? 'Write here what you have answered, before you choose “Settled”.' : textarea(v, o))

export const Complaints: CollectionConfig = {
  slug: 'complaints',
  labels: { singular: 'Complaint', plural: 'Complaints' },
  admin: {
    useAsTitle: 'number', group: 'Enquiries', hidden, defaultColumns: ['number', 'receivedAt', 'daysLeft', 'state'],
    description: 'Every complaint is confirmed within 48 hours and settled within one month. Type in here what somebody tells you by telephone or in a boutique: it gets a number too.',
  },
  access: { read: isEditorOrOwner, create: isEditorOrOwner, update: isEditorOrOwner, delete: nobody }, disableDuplicate: true,
  hooks: { beforeChange: [newComplaint], afterChange: [complaintChanged], afterOperation: [noteOpened] },
  fields: [
    { name: 'daysLeft', label: 'Time left', type: 'ui', admin: { components: { Field: '@/components/admin/Nothing#Nothing', Cell: '@/components/admin/DaysLeft#DaysLeft' } } },
    row(text('number', 'Number', { unique: true, ...recorded, admin: { readOnly: true, description: 'Given by the site when this is saved.' } }), moment('receivedAt', 'Received', { ...recorded, admin: { date: { pickerAppearance: 'dayAndTime' }, description: 'Empty: now.' } }), day('settleBy', 'To be settled by', { ...recorded, admin: { readOnly: true, description: 'One month later.' } })),
    row(text('name', 'Name', { required: true }), text('phone', 'Phone', { validate: oneOfTwo }), field('email')('email', 'E-mail')),
    row(text('orderNumber', 'Order number, as it was given', recorded), to('order', 'The order', 'orders', { admin: { description: 'Look it up, and choose it here.' } }), choice('via', 'How it came', [['site', 'On the site'], ['phone', 'By telephone'], ['boutique', 'In a boutique'], ['email', 'By e-mail']], { defaultValue: 'phone', ...recorded })),
    long('text', 'What happened', { required: true, maxLength: 4000, ...recorded }),
    row(moment('copySentAt', 'Copy sent on', { admin: { date: { pickerAppearance: 'dayAndTime' }, description: 'The person gets a copy of what stands above within 48 hours. Filled in here when it has left by e-mail. Otherwise send it by WhatsApp or by post, and say so here.' } }), choice('copySentBy', 'Sent by', [['email', 'E-mail'], ['whatsapp', 'WhatsApp'], ['post', 'Post'], ['hand', 'By hand']])),
    long('answer', 'Your answer', { validate: answered, admin: { description: 'It goes to the person by e-mail when you choose “Settled” and save. If there is no e-mail address, please call.' } }),
    choice('state', 'State', [['new', 'New'], ['in-hand', 'In hand'], ['settled', 'Settled']], { required: true, defaultValue: 'new', index: true, admin: { position: 'sidebar' } }),
    moment('settledAt', 'Settled on', { ...recorded, admin: { position: 'sidebar', readOnly: true, date: { pickerAppearance: 'dayAndTime' }, condition: (d: More) => Boolean(d?.settledAt) } }),
    text('sender', 'Connection', { index: true, ...SECRET }),
  ],
}
