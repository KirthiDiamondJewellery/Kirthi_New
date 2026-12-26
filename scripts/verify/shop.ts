/** The whole way of a buyer in a real browser, against the stand-in for Razorpay (27.3). Not built yet (builder B), and index.ts does not call it: a check that looks at nothing must not stand in the report. */
export async function shopChecks(_base: string, _admin: { email: string; password: string }): Promise<void> { throw new Error('The checks of online buying are not built yet.') }
