/**
 * سجل التنقل بين الأماكن على اللوحة: بعد القفز من رابط أو مخطط أو بحث يعود «رجوع» إلى المكان السابق (الكاميرا والتحديد)،
 * و«تقدّم» يعيد ما رجعت عنه، كأزرار المتصفح. دوال صافية بلا React؛ المخزن يحمل الحالة ولا يحفظها (عرض فقط، لا يُحفظ مع اللوحة).
 */
export interface NavEntry {
  x: number
  y: number
  zoom: number
  selectedIds: readonly string[]
}

export interface NavHistory {
  back: readonly NavEntry[]
  forward: readonly NavEntry[]
}

export const NAV_LIMIT = 50
export const EMPTY_NAV: NavHistory = { back: [], forward: [] }

/** لقطتان «متماثلتان» إن لم يتحرك شيء يُرى: لا نسجل قفزة لا تغيّر المكان */
function sameView(a: NavEntry, b: NavEntry): boolean {
  return (
    Math.abs(a.x - b.x) < 1 &&
    Math.abs(a.y - b.y) < 1 &&
    Math.abs(a.zoom - b.zoom) < 0.01 &&
    a.selectedIds.length === b.selectedIds.length &&
    a.selectedIds.every((id, index) => id === b.selectedIds[index])
  )
}

/** يسجل المكان الذي نغادره. قفزة جديدة تمحو «التقدّم» (كالمتصفح). */
export function recordJump(history: NavHistory, from: NavEntry): NavHistory {
  const top = history.back[history.back.length - 1]
  if (top && sameView(top, from)) return history.forward.length === 0 ? history : { back: history.back, forward: [] }
  return { back: [...history.back, from].slice(-NAV_LIMIT), forward: [] }
}

export interface NavStep {
  history: NavHistory
  target: NavEntry
}

/** يرجع خطوة: الهدف آخر مكان مسجّل، ومكانك الحالي يصير في «التقدّم». null إن لم يبقَ ما يُرجع إليه. */
export function goBack(history: NavHistory, current: NavEntry): NavStep | null {
  const target = history.back[history.back.length - 1]
  if (!target) return null
  return { target, history: { back: history.back.slice(0, -1), forward: [...history.forward, current].slice(-NAV_LIMIT) } }
}

export function goForward(history: NavHistory, current: NavEntry): NavStep | null {
  const target = history.forward[history.forward.length - 1]
  if (!target) return null
  return { target, history: { back: [...history.back, current].slice(-NAV_LIMIT), forward: history.forward.slice(0, -1) } }
}

/** يحذف من الهدف معرّفات بطاقات لم تعد موجودة (حُذفت بعد التسجيل) */
export function existingSelection(entry: NavEntry, existingIds: ReadonlySet<string>): string[] {
  return entry.selectedIds.filter((id) => existingIds.has(id))
}
