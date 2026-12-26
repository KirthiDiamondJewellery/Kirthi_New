/** What the buttons of an order are sent to (13.6). Not built yet (builder C): nothing is done, and the page of the order is told so. */
export const dynamic = 'force-dynamic'
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  return new Response(null, { status: 303, headers: { location: `/order/${(await params).token}?said=not-now#now` } })
}
