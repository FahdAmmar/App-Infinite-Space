import { normalizeSearch } from './command-search'
import { addDays, isValidDueDate, weekStart, type DueKey } from './due-dates'

/**
 * مفسّر تواريخ بلغة طبيعية (عربي وإنجليزي) بلا مكتبة: «غداً»، «الأحد القادم»، «بعد أسبوعين»، "next friday"، "in 3 days"، "Nov 25".
 * يعيد تاريخاً تقويمياً محلياً (YYYY-MM-DD) كبقية المواعيد، أو null إن لم يفهم شيئاً: لا تخمين صامت.
 * قرارات الغموض (موثّقة هنا لأنها لا تُستنتج من الكود):
 *  - اسم يوم وحده = أقرب يوم بهذا الاسم بعد اليوم (لا اليوم نفسه)؛ «next» = ذلك اليوم في الأسبوع التالي (الأسبوع يبدأ الاثنين).
 *  - «شهر يوم» دون سنة = هذه السنة، وإن فات الموعد فالسنة القادمة.
 */
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

/** كلمات تُهمل في بداية العبارة («due friday» و«موعد الجمعة») */
const FILLERS = new Set(['due', 'on', 'by', 'before', 'until', 'this', 'at', 'موعد', 'في', 'يوم', 'قبل', 'حتي', 'ليوم'])

// الأسماء أدناه مكتوبة بعد التطبيع (normalizeSearch): الألف المهموزة ألفاً، والتاء المربوطة هاءً
const WEEKDAYS: readonly (readonly string[])[] = [
  ['sunday', 'sun', 'الاحد'],
  ['monday', 'mon', 'الاثنين'],
  ['tuesday', 'tue', 'tues', 'الثلاثاء'],
  ['wednesday', 'wed', 'الاربعاء'],
  ['thursday', 'thu', 'thur', 'thurs', 'الخميس'],
  ['friday', 'fri', 'الجمعه'],
  ['saturday', 'sat', 'السبت'],
]
const MONTHS: readonly (readonly string[])[] = [
  ['january', 'jan', 'يناير'],
  ['february', 'feb', 'فبراير'],
  ['march', 'mar', 'مارس'],
  ['april', 'apr', 'ابريل'],
  ['may', 'مايو'],
  ['june', 'jun', 'يونيو'],
  ['july', 'jul', 'يوليو'],
  ['august', 'aug', 'اغسطس'],
  ['september', 'sep', 'sept', 'سبتمبر'],
  ['october', 'oct', 'اكتوبر'],
  ['november', 'nov', 'نوفمبر'],
  ['december', 'dec', 'ديسمبر'],
]
const WORD_NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10 }

export interface ParsedDate {
  date: DueKey
  /** العبارة التي فُهمت (بعد التطبيع)، للعرض والاختبار */
  phrase: string
}

function normalizeInput(text: string): string {
  return normalizeSearch(text)
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/[\u060C,!؟?؛;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parts(key: DueKey): { year: number; month: number; day: number } {
  const [year = 0, month = 0, day = 0] = key.split('-').map(Number)
  return { year, month, day }
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function weekdayOf(key: DueKey): number {
  const { year, month, day } = parts(key)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

/** يضيف أشهراً مع تقصير اليوم إلى آخر الشهر الهدف (31 يناير + شهر = 28 فبراير) */
function addMonths(key: DueKey, months: number): DueKey {
  const { year, month, day } = parts(key)
  const target = new Date(Date.UTC(year, month - 1 + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  return `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(Math.min(day, lastDay))}`
}

function endOfMonth(key: DueKey): DueKey {
  const { year, month } = parts(key)
  return `${year}-${pad(month)}-${pad(new Date(Date.UTC(year, month, 0)).getUTCDate())}`
}

function findIndex(table: readonly (readonly string[])[], word: string): number {
  return table.findIndex((names) => names.includes(word))
}

/** أقرب يوم أسبوع بعد اليوم (لا اليوم نفسه) */
function upcomingWeekday(today: DueKey, weekday: number): DueKey {
  return addDays(today, ((weekday - weekdayOf(today) + 7) % 7) || 7)
}

/** اليوم نفسه في الأسبوع التالي (الاثنين أول الأسبوع) */
function weekdayNextWeek(today: DueKey, weekday: number): DueKey {
  return addDays(weekStart(today), 7 + ((weekday + 6) % 7))
}

function shift(today: DueKey, amount: number, unit: 'day' | 'week' | 'month'): DueKey {
  if (unit === 'month') return addMonths(today, amount)
  return addDays(today, unit === 'week' ? amount * 7 : amount)
}

function unitOf(word: string): 'day' | 'week' | 'month' | null {
  if (/^days?$/.test(word)) return 'day'
  if (/^weeks?$/.test(word)) return 'week'
  if (/^months?$/.test(word)) return 'month'
  return null
}

/** يحاول فهم عبارة واحدة كاملة (لا جزءاً منها) */
function matchPhrase(phrase: string, today: DueKey): DueKey | null {
  if (phrase === 'today' || phrase === 'اليوم') return today
  if (['tomorrow', 'tmrw', 'tmr', 'غدا', 'بكره', 'بكرا'].includes(phrase)) return addDays(today, 1)
  if (phrase === 'day after tomorrow' || phrase === 'بعد غد' || phrase === 'بعد بكره') return addDays(today, 2)
  if (phrase === 'next week' || phrase === 'الاسبوع القادم' || phrase === 'الاسبوع الجاي') return addDays(weekStart(today), 7)
  if (phrase === 'next month' || phrase === 'الشهر القادم' || phrase === 'الشهر الجاي') return addMonths(today, 1)
  if (['end of month', 'end of the month', 'اخر الشهر', 'نهايه الشهر'].includes(phrase)) return endOfMonth(today)

  if (/^\d{4}-\d{2}-\d{2}$/.test(phrase)) return isValidDueDate(phrase) ? phrase : null

  const relative = /^in (\d+|[a-z]+) ([a-z]+)$/.exec(phrase)
  if (relative) {
    const amount = /^\d+$/.test(relative[1] ?? '') ? Number(relative[1]) : WORD_NUMBERS[relative[1] ?? '']
    const unit = unitOf(relative[2] ?? '')
    if (amount !== undefined && unit !== null && amount > 0 && amount <= 366) return shift(today, amount, unit)
    return null
  }

  // «بعد يومين» «بعد أسبوعين» «بعد 3 أيام» «بعد 2 اسابيع» «بعد شهر»
  const arabicRelative = /^بعد (?:(\d+) )?(يوم|يومين|ايام|اسبوع|اسبوعين|اسابيع|شهر|شهرين|اشهر)$/.exec(phrase)
  if (arabicRelative) {
    const count = arabicRelative[1] === undefined ? null : Number(arabicRelative[1])
    const word = arabicRelative[2] ?? ''
    const dual = word === 'يومين' || word === 'اسبوعين' || word === 'شهرين'
    if (count !== null && dual) return null
    const amount = count ?? (dual ? 2 : 1)
    if (amount <= 0 || amount > 366) return null
    const unit = word.startsWith('يوم') || word === 'ايام' ? 'day' : word.startsWith('اسبوع') || word === 'اسابيع' ? 'week' : 'month'
    return shift(today, amount, unit)
  }

  // اسم يوم: "friday" و"next friday" و"الجمعة" و"الجمعة القادم"
  const weekdayWords = /^(?:(next) )?([a-z]+)$/.exec(phrase) ?? /^(ال[ء-ي]+?)(?: (القادم|الجاي))?$/.exec(phrase)
  if (weekdayWords) {
    const isEnglish = /^[a-z]/.test(phrase)
    const word = isEnglish ? (weekdayWords[2] ?? '') : (weekdayWords[1] ?? '')
    const weekday = findIndex(WEEKDAYS, word)
    if (weekday >= 0) {
      const next = isEnglish ? weekdayWords[1] === 'next' : weekdayWords[2] !== undefined
      return next ? weekdayNextWeek(today, weekday) : upcomingWeekday(today, weekday)
    }
  }

  // «nov 25» و«25 nov» و«25 نوفمبر»؛ السنة: هذه السنة، وإن فات الموعد فالقادمة
  const monthFirst = /^([a-z]+|[ء-ي]+) (\d{1,2})(?:st|nd|rd|th)?$/.exec(phrase)
  const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)? ([a-z]+|[ء-ي]+)$/.exec(phrase)
  const named = monthFirst ? { month: monthFirst[1] ?? '', day: Number(monthFirst[2]) } : dayFirst ? { month: dayFirst[2] ?? '', day: Number(dayFirst[1]) } : null
  if (named) {
    const month = findIndex(MONTHS, named.month)
    if (month < 0) return null
    const { year } = parts(today)
    for (const candidateYear of [year, year + 1]) {
      const candidate = `${candidateYear}-${pad(month + 1)}-${pad(named.day)}`
      if (isValidDueDate(candidate) && candidate >= today) return candidate
    }
  }
  return null
}

/**
 * يبحث عن موعد في آخر النص (حتى خمس كلمات، الأطول أولاً): «اتصل بسارة الجمعة» ← الجمعة، و«due next friday» ← الجمعة التالية.
 * لا يقرأ وسط النص عمداً: كلمة «mar» أو «sun» في جملة عادية يجب ألا تصنع موعداً.
 */
export function parseNaturalDate(text: string, today: DueKey): ParsedDate | null {
  const words = normalizeInput(text).split(' ').filter((word) => word !== '')
  while (words.length > 0 && FILLERS.has(words[0] ?? '') && words.length > 1) words.shift()
  for (let size = Math.min(5, words.length); size >= 1; size -= 1) {
    const phrase = words.slice(-size).join(' ')
    const date = matchPhrase(phrase, today)
    if (date !== null) return { date, phrase }
  }
  return null
}
