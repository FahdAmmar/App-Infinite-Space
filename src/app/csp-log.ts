/**
 * سجل محلي لمخالفات سياسة أمان المحتوى (CSP).
 *
 * السياسة ما زالت في وضع Report-Only، وبلا خادم لا يوجد عنوان تقارير؛ فكانت أي مخالفة بعد النشر على Vercel
 * تختفي في كونسول المتصفح ولا يراها أحد، وهذا كان الشرط الناقص قبل تفعيل السياسة فعلياً.
 * هنا نلتقط الحدث ونخزّن ملخصاً صغيراً في sessionStorage (يزول بإغلاق التبويب) كي يظهر في «نسخ التشخيص».
 *
 * الخصوصية: نحفظ اسم التوجيه ونوع المخالفة وأصل العنوان المحظور فقط. لا مسار ولا استعلام ولا ملف مصدر ولا محتوى.
 */
export interface CspViolationRecord {
  /** التوجيه الفعلي (مثل script-src-elem) */
  directive: string
  /** inline | eval | data | blob | أصل الموقع (origin) | other */
  target: string
  /** report = ما زالت وضع المراقبة، enforce = حُجب فعلاً */
  disposition: 'report' | 'enforce'
  count: number
}

export const CSP_LOG_KEY = 'infinitespace.csp-violations'
export const CSP_LOG_LIMIT = 20

/** يختصر العنوان المحظور إلى ما لا يكشف شيئاً شخصياً: كلمة المصدر أو أصل الموقع فقط. */
export function describeBlockedTarget(blockedUri: string): string {
  const value = blockedUri.trim()
  if (value === '' || value === 'inline' || value === 'eval' || value === 'data' || value === 'blob') return value === '' ? 'other' : value
  if (value.startsWith('data:')) return 'data'
  if (value.startsWith('blob:')) return 'blob'
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : 'other'
  } catch {
    return 'other'
  }
}

/** يضيف مخالفة إلى القائمة: المكرَّرة (نفس التوجيه والهدف) تزيد عدّادها، والقائمة محدودة العدد. */
export function addViolation(list: readonly CspViolationRecord[], incoming: Omit<CspViolationRecord, 'count'>): CspViolationRecord[] {
  const index = list.findIndex((item) => item.directive === incoming.directive && item.target === incoming.target && item.disposition === incoming.disposition)
  if (index >= 0) return list.map((item, i) => (i === index ? { ...item, count: item.count + 1 } : item))
  return [...list, { ...incoming, count: 1 }].slice(-CSP_LOG_LIMIT)
}

function isRecord(value: unknown): value is CspViolationRecord {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.directive === 'string' &&
    typeof item.target === 'string' &&
    (item.disposition === 'report' || item.disposition === 'enforce') &&
    typeof item.count === 'number' &&
    Number.isFinite(item.count)
  )
}

export function readCspLog(store: Pick<Storage, 'getItem'> | null = safeSession()): CspViolationRecord[] {
  if (!store) return []
  try {
    const raw = store.getItem(CSP_LOG_KEY)
    if (raw === null) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isRecord).slice(-CSP_LOG_LIMIT) : []
  } catch {
    return []
  }
}

/** أسطر جاهزة لنص التشخيص. */
export function formatCspLog(records: readonly CspViolationRecord[]): string[] {
  if (records.length === 0) return ['CSP violations: none recorded']
  return [`CSP violations: ${records.length} kind(s)`, ...records.map((item) => `  ${item.directive} ← ${item.target} (${item.disposition}) ×${item.count}`)]
}

function safeSession(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage
  } catch {
    return null // الوصول إلى sessionStorage قد يرمي في وضع حظر الكوكيز
  }
}

/** يبدأ الالتقاط؛ يعيد دالة تُوقفه. لا يرمي أبداً: السجل مساعد تشخيص لا يجوز أن يُسقط التطبيق. */
export function installCspLog(target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window, store: Storage | null = safeSession()): () => void {
  const onViolation = (event: Event) => {
    if (!store) return
    try {
      const violation = event as SecurityPolicyViolationEvent
      const next = addViolation(readCspLog(store), {
        directive: violation.effectiveDirective || violation.violatedDirective || 'unknown',
        target: describeBlockedTarget(violation.blockedURI ?? ''),
        disposition: violation.disposition === 'enforce' ? 'enforce' : 'report',
      })
      store.setItem(CSP_LOG_KEY, JSON.stringify(next))
    } catch {
      /* التخزين ممتلئ أو محظور: نتجاهل */
    }
  }
  target.addEventListener('securitypolicyviolation', onViolation)
  return () => target.removeEventListener('securitypolicyviolation', onViolation)
}
