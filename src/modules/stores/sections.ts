export const HOME_SECTIONS: Record<string, string> = {
  featured: 'Онцлох бараа', new: 'Шинэ бараа', best: 'Их зарагдсан', sale: 'Хямдралтай бараа',
}

/** Ordered list of visible homepage sections; stored as JSON array of keys. */
export function sectionsOf(value: string | null): string[] {
  if (!value) return Object.keys(HOME_SECTIONS)
  try {
    return (JSON.parse(value) as string[]).filter((k) => k in HOME_SECTIONS)
  } catch {
    return Object.keys(HOME_SECTIONS)
  }
}
