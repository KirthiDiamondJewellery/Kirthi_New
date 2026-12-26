/** What went wrong, for the log: the kind of fault, never the visitor's words. A database error repeats everything that was sent in its message. */
export const fault = (e: unknown) => {
  const x = (e ?? {}) as { name?: string; code?: string; cause?: { code?: string; constraint?: string; table?: string } }
  return { kind: x.name, code: x.code ?? x.cause?.code, constraint: x.cause?.constraint, table: x.cause?.table }
}
