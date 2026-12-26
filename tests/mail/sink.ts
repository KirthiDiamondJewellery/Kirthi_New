export type Caught = { from: string; to: string; subject: string; text: string }
/** A mail server on this machine that keeps what it gets, so that no test ever writes to anybody. Not built yet (builder B). */
export const mailSink = async (_port?: number): Promise<{ port: number; mails: Caught[]; close: () => Promise<void> }> => { throw new Error('The mail server for tests is not built yet (builder B).') }
