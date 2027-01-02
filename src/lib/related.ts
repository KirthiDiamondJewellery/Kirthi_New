type Tagged = { id: number; category?: string | null; tags?: string[] | null }

/** Each tag of an article once, with what makes it the same as another: capital letters, spaces and the way an accent is stored do not count. */
const named = (a: Pick<Tagged, 'tags'>) => new Map((a.tags ?? []).map((t) => [t.normalize('NFKC').toLowerCase().replace(/\s+/g, ''), t.trim()] as const).filter(([key]) => key))
/** The tags of an article as they were typed, each once. */
export const tagsOf = (a: Pick<Tagged, 'tags'>) => [...named(a).values()]

/** What an article leads on to when nobody has chosen: most tags in common first, then its own category, then the order of the list, which begins with the newest. */
export function related<T extends Tagged>(a: Tagged, all: T[], most = 3): T[] {
  const own = named(a), near = (x: T) => Number(x.category === a.category), shared = new Map(all.map((x) => [x, [...named(x).keys()].filter((t) => own.has(t)).length]))
  return all.filter((x) => x.id !== a.id).sort((x, y) => shared.get(y)! - shared.get(x)! || near(y) - near(x)).slice(0, most)
}
