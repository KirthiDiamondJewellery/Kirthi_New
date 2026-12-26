/** Razorpay's messages (12.1). Not built yet (builder B): it answers as it will while no webhook secret is set. Nothing is read and nothing is stored, and Razorpay tries again. */
export const dynamic = 'force-dynamic'
export const POST = () => new Response('Not set up.', { status: 503 })
