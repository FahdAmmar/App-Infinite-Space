import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { getStatus } from './card-flags'
import { buildNameIndex, cardTexts, extractWikiTargets, normalizeLinkName } from './wiki-links'

/**
 * «مراجعة الأفكار»: ما يستحق العودة إليه. كله مشتق من بيانات اللوحة (طوابع التعديل الموجودة أصلاً في كل بطاقة)،
 * فلا حقل جديد ولا شيء يُخزَّن، ولا يُحسب والمراجعة مغلقة.
 */
export const DAY_MS = 86_400_000
export const STALE_DAY_OPTIONS = [14, 30, 90] as const
export type StaleDays = (typeof STALE_DAY_OPTIONS)[number]

export interface ReviewSummary {
  /** عدد البطاقات (دون المجموعات) */
  cards: number
  /** بطاقات لم تُعدَّل منذ المدة المطلوبة، الأقدم أولاً (المنجزة مستثناة: ليست فكرة منسية) */
  staleIds: string[]
  /** بطاقات بلا أي اتصال: لا سهم يدخلها أو يخرج منها، ولا رابط [[…]] إليها أو منها */
  loneIds: string[]
}

function connectedIds(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): Set<string> {
  const connected = new Set<string>()
  for (const edge of edges) {
    connected.add(edge.source)
    connected.add(edge.target)
  }
  const index = buildNameIndex(nodes)
  for (const node of nodes) {
    for (const text of cardTexts(node)) {
      for (const raw of extractWikiTargets(text)) {
        const target = index.get(normalizeLinkName(raw))
        if (target === undefined || target === node.id) continue
        connected.add(node.id)
        connected.add(target)
      }
    }
  }
  return connected
}

export function buildReview(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[], now: number, staleDays: number): ReviewSummary {
  const cutoff = now - staleDays * DAY_MS
  const connected = connectedIds(nodes, edges)
  const cards = nodes.filter((node) => node.type !== 'group')
  const stale = cards.filter((node) => node.data.updatedAt <= cutoff && getStatus(node) !== 'done')
  stale.sort((a, b) => a.data.updatedAt - b.data.updatedAt || a.id.localeCompare(b.id))
  return {
    cards: cards.length,
    staleIds: stale.map((node) => node.id),
    loneIds: cards.filter((node) => !connected.has(node.id)).map((node) => node.id),
  }
}

/**
 * يختار فكرة لإعادتها إلى الواجهة: من المنسية إن وُجدت (الأقدم نصفها أرجح)، وإلا من كل البطاقات.
 * `random` يُمرَّر كي يبقى الاختيار قابلاً للاختبار؛ `exclude` يمنع تكرار آخر فكرة معروضة عند وجود غيرها.
 */
export function pickResurface(summary: ReviewSummary, random: () => number, exclude: string | null): string | null {
  const pool = summary.staleIds.length > 0 ? summary.staleIds : summary.loneIds
  if (pool.length === 0) return null
  const choices = pool.length > 1 ? pool.filter((id) => id !== exclude) : pool
  const oldestHalf = choices.slice(0, Math.max(1, Math.ceil(choices.length / 2)))
  const index = Math.min(oldestHalf.length - 1, Math.floor(random() * oldestHalf.length))
  return oldestHalf[index] ?? null
}

/** عدد الأيام الكاملة منذ التعديل (0 = اليوم). */
export function daysSince(timestamp: number, now: number): number {
  return Math.max(0, Math.floor((now - timestamp) / DAY_MS))
}
