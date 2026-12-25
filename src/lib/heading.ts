/** What an entry is known by, whatever its list calls that. */
export const headingOf = (d: Record<string, unknown> | null | undefined, none = String(d?.id ?? '')) => String(d?.title || d?.name || d?.question || d?.source || d?.filename || none)
