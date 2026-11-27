import { createId } from '@/lib/id'

/**
 * عمليات بحث محفوظة (مثل «status:doing due:<7d»): تفضيل شخصي صغير مشترك بين المساحات، يُحفظ في localStorage.
 * ما يُقرأ من التخزين غير موثوق: كل مدخل يُنظَّف ويُقصّ، وغير الصالح يُسقط.
 */
export interface SavedSearch {
  id: string
  name: string
  query: string
}

export const MAX_SAVED_SEARCHES = 20
const NAME_MAX = 60
const QUERY_MAX = 200

export function createSavedSearch(query: string): SavedSearch | null {
  const clean = query.replace(/\s+/g, ' ').trim().slice(0, QUERY_MAX)
  return clean === '' ? null : { id: createId(), name: clean.slice(0, NAME_MAX), query: clean }
}

export function sanitizeSavedSearches(raw: unknown): SavedSearch[] {
  if (!Array.isArray(raw)) return []
  const out: SavedSearch[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const { id, name, query } = item as Record<string, unknown>
    if (typeof id !== 'string' || id === '' || id.length > 64 || seen.has(id)) continue
    if (typeof query !== 'string' || query.trim() === '') continue
    seen.add(id)
    out.push({ id, query: query.trim().slice(0, QUERY_MAX), name: (typeof name === 'string' && name.trim() !== '' ? name.trim() : query.trim()).slice(0, NAME_MAX) })
    if (out.length >= MAX_SAVED_SEARCHES) break
  }
  return out
}
