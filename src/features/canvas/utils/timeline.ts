import type { CanvasNode } from '../types/nodes'
import { getDueDate } from './card-flags'
import { addDays, dueState, formatDate, formatDue, todayKey, weekStart, type DueKey, type DueState } from './due-dates'
import { getAbsolutePosition } from './group-utils'
import { nodeLabel } from './outline'
import { isDone } from './progress'

export interface TimelineItem {
  id: string
  label: string
  due: DueKey
  state: DueState
  /** تاريخ مقروء: Today وTomorrow وNov 12 */
  dueText: string
}

export interface TimelineWeek {
  /** الاثنين الذي يبدأ به الأسبوع */
  start: DueKey
  label: string
  isCurrent: boolean
  items: TimelineItem[]
}

export interface Timeline {
  /** متأخرة وغير منجزة: عمود خاص أول الخط الزمني لأن مكانها الحقيقي في الماضي */
  overdue: TimelineItem[]
  weeks: TimelineWeek[]
  /** أبعد من آخر أسبوع معروض */
  later: TimelineItem[]
  undated: number
  /** منجزة بموعد في أسبوع مضى: لا تُعرض (تاريخ لا مهمة) لكنها تُحصى */
  doneEarlier: number
}

/** أسابيع الخط الزمني المعروضة: الحالي وما بعده. أكثر من ذلك يذهب إلى «Later». */
export const MIN_WEEKS = 4
export const MAX_WEEKS = 12

/**
 * الخط الزمني للبطاقات ذات الموعد، بأسابيع تبدأ بالاثنين. يُرسم دائماً أسبوع اليوم وما يليه (حتى لو كان فارغاً)
 * كي يُرى الفراغ القادم، ويتسع حتى آخر موعد في حدود 12 أسبوعاً. دالة نقية لا تقرأ الساعة: «اليوم» يُمرَّر.
 */
export function buildTimeline(nodes: readonly CanvasNode[], today: DueKey = todayKey()): Timeline {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const reading = (a: TimelineItem, b: TimelineItem): number => {
    const pa = getAbsolutePosition(byId.get(a.id) as CanvasNode, byId)
    const pb = getAbsolutePosition(byId.get(b.id) as CanvasNode, byId)
    return a.due.localeCompare(b.due) || pa.y - pb.y || pa.x - pb.x || a.id.localeCompare(b.id)
  }

  const overdue: TimelineItem[] = []
  const dated: TimelineItem[] = []
  let undated = 0
  let doneEarlier = 0
  const thisWeek = weekStart(today)

  for (const node of nodes) {
    if (node.type === 'group') continue
    const due = getDueDate(node)
    if (due === null) {
      undated += 1
      continue
    }
    const done = isDone(node)
    const state = dueState(due, done, today)
    if (done && due < thisWeek) {
      doneEarlier += 1
      continue
    }
    const item: TimelineItem = { id: node.id, label: nodeLabel(node), due, state, dueText: formatDue(due, today) }
    if (state === 'overdue') overdue.push(item)
    else dated.push(item)
  }

  const lastDue = dated.reduce((max, item) => (item.due > max ? item.due : max), today)
  const wanted = Math.floor((Date.parse(`${weekStart(lastDue)}T00:00:00Z`) - Date.parse(`${thisWeek}T00:00:00Z`)) / (7 * 86_400_000)) + 1
  const count = Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, wanted))
  const weeks: TimelineWeek[] = Array.from({ length: count }, (_, index) => {
    const start = addDays(thisWeek, index * 7)
    return { start, label: `${formatDate(start, today)} – ${formatDate(addDays(start, 6), today)}`, isCurrent: index === 0, items: [] }
  })
  const horizon = addDays(thisWeek, count * 7)
  const later: TimelineItem[] = []
  for (const item of [...dated].sort(reading)) {
    // لا يصل إلى هنا موعد قبل أسبوع اليوم: المتأخر في عمود «overdue»، والمنجز القديم محسوب في doneEarlier
    const index = Math.floor((Date.parse(`${weekStart(item.due)}T00:00:00Z`) - Date.parse(`${thisWeek}T00:00:00Z`)) / (7 * 86_400_000))
    if (item.due >= horizon) later.push(item)
    else (weeks[index] as TimelineWeek).items.push(item)
  }
  return { overdue: overdue.sort(reading), weeks, later, undated, doneEarlier }
}
