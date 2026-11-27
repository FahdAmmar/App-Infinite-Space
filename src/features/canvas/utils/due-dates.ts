import { intlLocale, t } from '@/i18n'
/**
 * المواعيد تواريخ تقويمية محلية نصاً (YYYY-MM-DD) لا لحظات زمنية: «الخميس» تبقى الخميس أينما فُتح الملف،
 * ولا يتبدّل اليوم بتغيّر المنطقة الزمنية أو التوقيت الصيفي. كل الحساب هنا بتواريخ UTC حتى لا تدخل ساعة صيفية في الفرق.
 */
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 86_400_000

export type DueKey = string

export function isValidDueDate(value: unknown): value is DueKey {
  if (typeof value !== 'string') return false
  const match = DATE_PATTERN.exec(value)
  if (!match) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  if (year < 1970 || year > 2200) return false
  const date = new Date(Date.UTC(year, month - 1, day))
  // التاريخ غير الموجود (31 فبراير) ينزلق إلى شهر آخر عند البناء فلا يطابق مدخله
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

const pad = (value: number): string => String(value).padStart(2, '0')

/** تاريخ اليوم بتوقيت الجهاز المحلي */
export function todayKey(now: number = Date.now()): DueKey {
  const date = new Date(now)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function toUtc(key: DueKey): number {
  const match = DATE_PATTERN.exec(key)
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : Number.NaN
}

export function addDays(key: DueKey, days: number): DueKey {
  const date = new Date(toUtc(key) + days * DAY_MS)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

/** عدد الأيام من a إلى b (موجب إن كان b لاحقاً) */
export function daysBetween(a: DueKey, b: DueKey): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS)
}

/** بداية الأسبوع (الاثنين) الذي يقع فيه التاريخ */
export function weekStart(key: DueKey): DueKey {
  const weekday = (new Date(toUtc(key)).getUTCDay() + 6) % 7
  return addDays(key, -weekday)
}

/** قريب = اليوم أو خلال الأيام الثلاثة التالية */
export const SOON_DAYS = 3

export type DueState = 'done' | 'overdue' | 'today' | 'soon' | 'later'

/** البطاقة المنجزة لا يلحقها تأخر ولا استعجال مهما كان موعدها. */
export function dueState(due: DueKey, done: boolean, today: DueKey): DueState {
  if (done) return 'done'
  const diff = daysBetween(today, due)
  if (diff < 0) return 'overdue'
  if (diff === 0) return 'today'
  return diff <= SOON_DAYS ? 'soon' : 'later'
}

// 'en-US' للإنجليزية كما كان؛ للعربية أرقام لاتينية وأسماء أشهر عربية (الاحتفاظ بترتيب «شهر يوم»)
const LOCALE = intlLocale() === 'en' ? 'en-US' : intlLocale()
const SHORT = new Intl.DateTimeFormat(LOCALE, { month: 'short', day: 'numeric', timeZone: 'UTC' })
const SHORT_WITH_YEAR = new Intl.DateTimeFormat(LOCALE, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

/** «Today» و«Tomorrow» و«Yesterday» قريباً، وإلا «Nov 12»، ومع السنة إن اختلفت عن سنة اليوم. */
export function formatDue(due: DueKey, today: DueKey): string {
  const diff = daysBetween(today, due)
  if (diff === 0) return t('Today')
  if (diff === 1) return t('Tomorrow')
  if (diff === -1) return t('Yesterday')
  const sameYear = due.slice(0, 4) === today.slice(0, 4)
  return (sameYear ? SHORT : SHORT_WITH_YEAR).format(new Date(toUtc(due)))
}

const LONG = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

/** «Fri, Nov 20, 2026»: اليوم والسنة معاً، لتأكيد ما فهمه المفسّر قبل أن نضبط الموعد به. */
export function formatDateLong(due: DueKey): string {
  return LONG.format(new Date(toUtc(due)))
}

/** تاريخ مطلق بلا كلمات نسبية (لحدود الأسابيع: «Nov 2 – Nov 8» لا «Nov 2 – Today») */
export function formatDate(due: DueKey, today: DueKey): string {
  const sameYear = due.slice(0, 4) === today.slice(0, 4)
  return (sameYear ? SHORT : SHORT_WITH_YEAR).format(new Date(toUtc(due)))
}

/** نص الشارة: يذكر التأخر بالكلمة (لا باللون وحده): «Overdue · Nov 5». */
export function dueBadgeText(due: DueKey, state: DueState, today: DueKey): string {
  const text = formatDue(due, today)
  return state === 'overdue' ? t('Overdue · {due}', { due: text }) : text
}
