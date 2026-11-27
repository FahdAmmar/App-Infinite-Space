/**
 * خطوط المحاذاة أثناء السحب: دوال نقية بلا React كي تُختبر بمعزل.
 *
 * الفكرة: لكل بطاقة ثلاثة خطوط رأسية (يسار، منتصف، يمين) وثلاثة أفقية (أعلى، منتصف، أسفل).
 * إن اقترب أحد خطوط ما نسحبه من خط بطاقة أخرى بأقل من العتبة نرسم خطاً مرشداً، ونُرجع الإزاحة
 * اللازمة لتتطابق الحافتان تماماً (تُطبَّق عند الإفلات لا أثناء الحركة، فلا يتصارع الالتقاط مع مؤشر المستخدم).
 */

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** خط مرشد: axis='x' خط رأسي عند الإحداثي position يمتد من from إلى to على المحور الآخر */
export interface GuideLine {
  axis: 'x' | 'y'
  position: number
  from: number
  to: number
}

export interface GuideResult {
  lines: GuideLine[]
  /** الإزاحة التي تجعل أقرب حافتين متطابقتين على كل محور (0 إن لم توجد حافة قريبة) */
  dx: number
  dy: number
}

/** العتبة بوحدة الشاشة (بكسل): تُقسم على التكبير لتصير بوحدة اللوحة، فيبقى الإحساس ثابتاً عند أي تكبير */
export const GUIDE_THRESHOLD_PX = 6

/** تفاوت المساواة بين حافتين (بوحدة اللوحة) لعدّهما على خط واحد */
const SAME_LINE_EPSILON = 0.5

/** أقصى عدد بطاقات تُقارَن: فوقه نتوقف عن الإرشاد كي لا يتأخر السحب في لوحات ضخمة */
export const GUIDE_MAX_CANDIDATES = 4000

interface Edges {
  lo: number
  mid: number
  hi: number
}

const horizontalEdges = (rect: Rect): Edges => ({ lo: rect.x, mid: rect.x + rect.width / 2, hi: rect.x + rect.width })
const verticalEdges = (rect: Rect): Edges => ({ lo: rect.y, mid: rect.y + rect.height / 2, hi: rect.y + rect.height })

const values = (edges: Edges): number[] => [edges.lo, edges.mid, edges.hi]

/** أصغر إزاحة (بإشارتها) بين أي حافة مما نسحبه وأي حافة من الآخرين ضمن العتبة؛ null إن لم توجد */
function bestOffset(moving: Edges, others: readonly Edges[], threshold: number): number | null {
  let best: number | null = null
  for (const other of others) {
    for (const target of values(other)) {
      for (const own of values(moving)) {
        const delta = target - own
        if (Math.abs(delta) <= threshold && (best === null || Math.abs(delta) < Math.abs(best))) best = delta
      }
    }
  }
  return best
}

export function computeGuides(moving: Rect, others: readonly Rect[], threshold: number): GuideResult {
  if (others.length === 0 || others.length > GUIDE_MAX_CANDIDATES || !(threshold > 0)) return { lines: [], dx: 0, dy: 0 }

  const dx = bestOffset(horizontalEdges(moving), others.map(horizontalEdges), threshold) ?? 0
  const dy = bestOffset(verticalEdges(moving), others.map(verticalEdges), threshold) ?? 0
  // الموضع بعد الالتقاط: عليه نرسم الخطوط ونحسب الحافات المتطابقة فعلاً
  const snapped: Rect = { ...moving, x: moving.x + dx, y: moving.y + dy }

  const lines: GuideLine[] = []
  const seen = new Set<string>()
  const add = (axis: 'x' | 'y', position: number, a0: number, a1: number, b0: number, b1: number): void => {
    // مفتاح الخط: المحور والموضع مقرّباً؛ نمدّ الخط الواحد ليشمل كل البطاقات المتطابقة معه
    const key = `${axis}:${Math.round(position * 2)}`
    const existing = lines.find((line) => seen.has(key) && line.axis === axis && Math.abs(line.position - position) < SAME_LINE_EPSILON)
    const from = Math.min(a0, b0)
    const to = Math.max(a1, b1)
    if (existing) {
      existing.from = Math.min(existing.from, from)
      existing.to = Math.max(existing.to, to)
      return
    }
    seen.add(key)
    lines.push({ axis, position, from, to })
  }

  const own = { h: horizontalEdges(snapped), v: verticalEdges(snapped) }
  for (const other of others) {
    const oh = horizontalEdges(other)
    const ov = verticalEdges(other)
    for (const x of values(oh)) {
      if (values(own.h).some((value) => Math.abs(value - x) < SAME_LINE_EPSILON)) add('x', x, snapped.y, snapped.y + snapped.height, other.y, other.y + other.height)
    }
    for (const y of values(ov)) {
      if (values(own.v).some((value) => Math.abs(value - y) < SAME_LINE_EPSILON)) add('y', y, snapped.x, snapped.x + snapped.width, other.x, other.x + other.width)
    }
  }
  return { lines, dx, dy }
}

/** المستطيل المحيط بعدة مستطيلات (لسحب أكثر من بطاقة معاً)؛ null لقائمة فارغة */
export function boundingRect(rects: readonly Rect[]): Rect | null {
  const [first, ...rest] = rects
  if (first === undefined) return null
  let minX = first.x
  let minY = first.y
  let maxX = first.x + first.width
  let maxY = first.y + first.height
  for (const rect of rest) {
    minX = Math.min(minX, rect.x)
    minY = Math.min(minY, rect.y)
    maxX = Math.max(maxX, rect.x + rect.width)
    maxY = Math.max(maxY, rect.y + rect.height)
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}
