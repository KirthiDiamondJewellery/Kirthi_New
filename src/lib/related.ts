type Tagged = { id: number; category?: string | null; tags?: string[] | null }

/** The tags of an article as they were typed, each once. Capital letters and spaces do not make another one. */
export const tagsOf = (a: Pick<Tagged, 'tags'>) => [...new Map((a.tags ?? []).map((t) => [t.trim().toLowerCase(), t.trim()] as const)).values()].filter(Boolean)
const same = (a: Pick<Tagged, 'tags'>) => tagsOf(a).map((t) => t.toLowerCase())

/** What an article leads on to when nobody has chosen: most tags in common first, then its own category, then the order of the list, which begins with the newest. */
export function related<T extends Tagged>(a: Tagged, all: T[], most = 3): T[] {
  const own = new Set(same(a)), shared = (x: T) => same(x).filter((t) => own.has(t)).length, near = (x: T) => Number(x.category === a.category)
  return all.filter((x) => x.id !== a.id).sort((x, y) => shared(y) - shared(x) || near(y) - near(x)).slice(0, most)
}
