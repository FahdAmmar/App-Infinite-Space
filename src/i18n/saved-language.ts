import { DEFAULT_LANGUAGE, UI_STORAGE_KEY, isLanguage, type Language } from './language'

/** يقرأ اللغة المحفوظة مباشرة من التخزين (قبل أن ينشأ ui-store)؛ أي خلل أو غياب تخزين يعني الإنجليزية. */
export function readSavedLanguage(): Language {
  try {
    const raw = localStorage.getItem(UI_STORAGE_KEY)
    const saved: unknown = raw ? (JSON.parse(raw) as { state?: { language?: unknown } }).state?.language : undefined
    return isLanguage(saved) ? saved : DEFAULT_LANGUAGE
  } catch {
    return DEFAULT_LANGUAGE
  }
}
