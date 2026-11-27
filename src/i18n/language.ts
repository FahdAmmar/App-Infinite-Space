/** لغات الواجهة المدعومة. الإنجليزية هي الأصل (نصوص الكود نفسها)، والعربية قاموس يُحمَّل عند الحاجة. */
export type Language = 'en' | 'ar'

export const DEFAULT_LANGUAGE: Language = 'en'

export const LANGUAGES: readonly Language[] = ['en', 'ar']

/** اسم كل لغة بلغتها هي، ليعرفها من لا يقرأ لغة الواجهة الحالية */
export const LANGUAGE_NAMES: Readonly<Record<Language, string>> = { en: 'English', ar: 'العربية' }

export const isLanguage = (value: unknown): value is Language => value === 'en' || value === 'ar'

export const directionOf = (language: Language): 'ltr' | 'rtl' => (language === 'ar' ? 'rtl' : 'ltr')

/** مفتاح التفضيلات المشترك مع ui-store والسكربت المضمّن في index.html (تغييره يكسر القراءة قبل أول رسم) */
export const UI_STORAGE_KEY = 'infinitespace:v1:ui'
