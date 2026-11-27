import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { getDueDate, getStatus } from './card-flags'
import { addDays, type DueKey } from './due-dates'
import { buildReview, DAY_MS } from './review'

/**
 * المراجعة الأسبوعية الموجّهة: خطوات متتابعة تجمع ما تعرفه لوحة «مراجعة الأفكار» وبيانات المواعيد في عادة واحدة:
 * الوارد ← المتأخر ← القادم هذا الأسبوع ← المنسي ← غير المتصل ← ملخص ما أُنجز. كلها مشتقة من اللوحة وقت الفتح؛ لا يُحفظ شيء.
 */
export const WEEK_DAYS = 7
export const FORGOTTEN_DAYS = 30

export type WeeklyStepId = 'inbox' | 'overdue' | 'upcoming' | 'forgotten' | 'unconnected' | 'summary'

export interface WeeklyReview {
  overdueIds: string[]
  upcomingIds: string[]
  forgottenIds: string[]
  unconnectedIds: string[]
  /** منجز خلال آخر أسبوع (آخر تعديل خلاله وحالته «تم») */
  doneThisWeekIds: string[]
}

export function buildWeeklyReview(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[], now: number, today: DueKey): WeeklyReview {
  const cards = nodes.filter((node) => node.type !== 'group')
  const horizon = addDays(today, WEEK_DAYS)
  const byDue = (a: CanvasNode, b: CanvasNode) => (getDueDate(a) ?? '').localeCompare(getDueDate(b) ?? '') || a.id.localeCompare(b.id)

  const overdue = cards.filter((node) => {
    const due = getDueDate(node)
    return due !== null && due < today && getStatus(node) !== 'done'
  })
  const upcoming = cards.filter((node) => {
    const due = getDueDate(node)
    return due !== null && due >= today && due <= horizon && getStatus(node) !== 'done'
  })
  const review = buildReview(nodes, edges, now, FORGOTTEN_DAYS)
  const doneCutoff = now - WEEK_DAYS * DAY_MS
  const done = cards.filter((node) => getStatus(node) === 'done' && node.data.updatedAt >= doneCutoff)
  done.sort((a, b) => b.data.updatedAt - a.data.updatedAt || a.id.localeCompare(b.id))
  return {
    overdueIds: overdue.sort(byDue).map((node) => node.id),
    upcomingIds: upcoming.sort(byDue).map((node) => node.id),
    forgottenIds: review.staleIds,
    unconnectedIds: review.loneIds,
    doneThisWeekIds: done.map((node) => node.id),
  }
}

/** الخطوات المعروضة: الوارد فقط إن كان فيه ما ينتظر، والفارغ منها يُتخطّى فلا تُهدَر دقيقة على قائمة لا شيء فيها */
export function weeklySteps(review: WeeklyReview, inboxWaiting: number): WeeklyStepId[] {
  const steps: WeeklyStepId[] = []
  if (inboxWaiting > 0) steps.push('inbox')
  if (review.overdueIds.length > 0) steps.push('overdue')
  if (review.upcomingIds.length > 0) steps.push('upcoming')
  if (review.forgottenIds.length > 0) steps.push('forgotten')
  if (review.unconnectedIds.length > 0) steps.push('unconnected')
  steps.push('summary')
  return steps
}
