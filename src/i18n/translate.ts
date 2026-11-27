import type { Language } from './language'
import { readSavedLanguage } from './saved-language'

type Dictionary = Readonly<Record<string, string>>

/**
 * حالة اللغة على مستوى الوحدة، لا في React: تُضبط مرة واحدة عند أول استيراد ثم لا تتغير في الصفحة نفسها
 * (تغيير اللغة يعيد تحميل الصفحة). لذلك يعمل t() في أي مكان دون hooks: المكوّنات، المخازن، الدوال النقية، والثوابت.
 */
let activeLanguage: Language = readSavedLanguage()
let dictionary: Dictionary = {}

/**
 * await على مستوى الوحدة: كل وحدة تستورد t() تنتظر هنا حتى يُحمَّل قاموس العربية (حزمة منفصلة لا يدفع ثمنها
 * المستخدم الإنجليزي)، فتجد الثوابت المعرّفة على مستوى الوحدة قاموسها جاهزاً قبل أن تُنفَّذ.
 * فشل التحميل (دون اتصال ولا نسخة مخزنة) لا يُسقط التطبيق: نكمل بالإنجليزية.
 */
if (activeLanguage === 'ar') {
  try {
    const [{ messagesAr }] = await Promise.all([import('./messages-ar'), import('./arabic-font')])
    dictionary = messagesAr
  } catch {
    activeLanguage = 'en'
  }
}

/** للاختبارات فقط: تبديل اللغة والقاموس دون تحميل الصفحة */
export function activateLanguage(language: Language, messages: Dictionary): void {
  activeLanguage = language
  dictionary = messages
}

export function getLanguage(): Language {
  return activeLanguage
}

/**
 * يترجم نصاً مصدره الإنجليزية (النص نفسه هو المفتاح: إن لم توجد ترجمة يظهر كما هو، فلا يظهر نص ناقص أبداً).
 * المعاملات بصيغة {name}: t('Delete {count} cards', { count: 3 }). ترتيب الكلمات يتبع الترجمة، فلا تُجمَع جمل من أجزاء.
 */
export function t(text: string, params?: Readonly<Record<string, string | number>>): string {
  const template = dictionary[text] ?? text
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (placeholder, key: string) => (key in params ? String(params[key]) : placeholder))
}

/**
 * المفرد والجمع: tn(3, '1 card', '{count} cards'). العربية تُترجم فيها صيغة الجمع بعبارة محايدة لا تتبع العدد
 * (مثل «البطاقات: {count}»)، فلا نحتاج قواعد الأعداد العربية الستة، ويبقى المفرد (count === 1) جملة مستقلة.
 */
export function tn(count: number, one: string, other: string, params?: Readonly<Record<string, string | number>>): string {
  return t(count === 1 ? one : other, { count, ...params })
}

/** إعدادات التنسيق (التواريخ والأرقام): أرقام لاتينية في العربية كي تطابق أرقام اللوحة والتكبير */
export function intlLocale(): string {
  return activeLanguage === 'ar' ? 'ar-u-nu-latn' : 'en'
}
