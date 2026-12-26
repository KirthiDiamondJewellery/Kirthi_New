/**
 * A tap opens a page at once, because Next.js has fetched it while its link was in view. It does so only for kinds of pages of
 * which it made one during the build (they stand in .next/server/prefetch-hints.json; read in Next 16.4.6). The pages of the house
 * are made on their first visit, so nothing was fetched and every tap waited for the line.
 *
 * So each kind makes one page in the build, at an address that no entry can have: `slugify` leaves nothing of it. It says that
 * there is nothing here, and nobody gets there, because the doorkeeper (src/proxy.ts) lets in only the addresses that exist.
 */
export const NO_ENTRY = '-'
