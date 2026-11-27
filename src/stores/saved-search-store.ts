import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { MAX_SAVED_SEARCHES, sanitizeSavedSearches, type SavedSearch } from '@/features/canvas/utils/saved-searches'

interface SavedSearchState {
  searches: SavedSearch[]
  /** false إن بلغنا الحد الأقصى أو وُجد بحث بالنص نفسه */
  addSearch: (search: SavedSearch) => boolean
  removeSearch: (id: string) => void
}

/** عمليات البحث المحفوظة: تفضيل صغير مشترك بين المساحات (انظر saved-searches.ts للقيود)، يُحفظ في localStorage كالمقتطفات. */
export const useSavedSearchStore = create<SavedSearchState>()(
  persist(
    (set, get) => ({
      searches: [],
      addSearch: (search) => {
        const { searches } = get()
        if (searches.length >= MAX_SAVED_SEARCHES || searches.some((existing) => existing.query === search.query)) return false
        set({ searches: [search, ...searches] })
        return true
      },
      removeSearch: (id) => set((state) => ({ searches: state.searches.filter((search) => search.id !== id) })),
    }),
    {
      name: 'infinitespace:v1:saved-searches',
      version: 0,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ searches: state.searches }),
      merge: (persisted, current) => ({
        ...current,
        searches: sanitizeSavedSearches(typeof persisted === 'object' && persisted !== null ? (persisted as { searches?: unknown }).searches : undefined),
      }),
    },
  ),
)
