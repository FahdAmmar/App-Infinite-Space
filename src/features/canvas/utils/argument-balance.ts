import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'

export interface ArgumentBalance {
  id: string
  pro: number
  con: number
  /** اعتراضات لا تعارضها أي بطاقة */
  unanswered: number
}

/**
 * ميزان كل فكرة تصلها وصلة «يدعم» أو «يعارض». البطاقة تُحسب مرة واحدة لكل جانب.
 * الأضعف أولاً: أكثر اعتراضات بلا رد، ثم أقل تأييداً.
 */
export function argumentBalance(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): ArgumentBalance[] {
  const cards = new Set(nodes.filter((node) => node.type !== 'group').map((node) => node.id))
  const sides = new Map<string, { pro: Set<string>; con: Set<string> }>()
  for (const { source, target, data } of edges) {
    const relation = data?.relation
    if (relation !== 'supports' && relation !== 'contradicts') continue
    if (source === target || !cards.has(source) || !cards.has(target)) continue
    const side = sides.get(target) ?? { pro: new Set<string>(), con: new Set<string>() }
    side[relation === 'supports' ? 'pro' : 'con'].add(source)
    sides.set(target, side)
  }
  const rebutted = new Set([...sides].filter(([, side]) => side.con.size > 0).map(([id]) => id))
  return [...sides]
    .map(([id, side]) => ({ id, pro: side.pro.size, con: side.con.size, unanswered: [...side.con].filter((from) => !rebutted.has(from)).length }))
    .sort((a, b) => b.unanswered - a.unanswered || a.pro - b.pro || a.id.localeCompare(b.id))
}
