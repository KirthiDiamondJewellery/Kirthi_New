/** The way back from Razorpay (12.2). Not built yet (builder B): no payment is looked for, so it leads to the page for an order that is not found. */
export const dynamic = 'force-dynamic'
export const GET = () => new Response(null, { status: 303, headers: { location: '/order/unknown' } })
