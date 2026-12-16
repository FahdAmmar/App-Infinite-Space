import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { getStatus } from './card-flags'
import { blockedIds, isBlocksEdge } from './dependencies'
import { isDone } from './progress'

/**
 * أهم البطاقات للعمل الآن: غير منجزة وغير محجوبة ولها أثر تخطيطي (حالة أو موعد أو قائمة مهام أو تحجب غيرها).
 * الترتيب: الأقرب موعداً (المتأخر أولاً)، ثم الأكثر فتحاً لغيرها، ثم «قيد العمل»، ثم المعرّف.
 */
export function whatNext(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[], limit = 3): CanvasNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const unblocks = new Map<string, number>()
  for (const edge of edges) {
    const target = byId.get(edge.target)
    if (isBlocksEdge(edge) && target && !isDone(target)) unblocks.set(edge.source, (unblocks.get(edge.source) ?? 0) + 1)
  }
  const blocked = blockedIds(nodes, edges)
  const due = (node: CanvasNode) => node.data.dueDate ?? '9999-99-99'
  const count = (node: CanvasNode) => unblocks.get(node.id) ?? 0
  const doing = (node: CanvasNode) => Number(getStatus(node) === 'doing')
  return nodes
    .filter((node) => node.type !== 'group' && !isDone(node) && !blocked.has(node.id))
    .filter((node) => getStatus(node) !== 'none' || node.data.dueDate !== undefined || node.type === 'checklist' || count(node) > 0)
    .sort((a, b) => due(a).localeCompare(due(b)) || count(b) - count(a) || doing(b) - doing(a) || a.id.localeCompare(b.id))
    .slice(0, limit)
}
