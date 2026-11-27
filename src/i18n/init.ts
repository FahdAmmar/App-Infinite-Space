import { directionOf, type Language } from './language'

/** يضبط lang وdir على <html> (السكربت المضمّن في index.html يفعل الشيء نفسه قبل أول رسم؛ هذا يؤكده بعد التحميل). */
export function applyDocumentLanguage(language: Language): void {
  document.documentElement.lang = language
  document.documentElement.dir = directionOf(language)
}
