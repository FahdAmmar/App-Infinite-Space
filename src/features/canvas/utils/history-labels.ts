import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { tn, t } from '@/i18n'

/** أبسط ما نحتاجه من لقطة التراجع (بنية مطابقة لا استيراد من المخازن: تبقى هذه الدالة في طبقة الأدوات) */
export interface DiffableState {
  nodes: readonly CanvasNode[]
  edges: readonly CanvasEdge[]
}

/**
 * يصف التغيير بين حالتين بجملة قصيرة للقائمة «سجل التراجع».
 * نشتق الاسم من الفرق الفعلي بين اللقطتين لا من اسم العملية: لا نحتاج وسم كل عملية في المخزن عند تسجيلها
 * (فلا تنسى عملية جديدة اسمها)، والفرق خطي بعدد العقد فيُحسب عند فتح القائمة فقط.
 */
export function describeChange(before: DiffableState, after: DiffableState): string {
  const beforeNodes = new Map(before.nodes.map((node) => [node.id, node]))
  const afterNodes = new Map(after.nodes.map((node) => [node.id, node]))
  const beforeEdges = new Map(before.edges.map((edge) => [edge.id, edge]))
  const afterEdges = new Map(after.edges.map((edge) => [edge.id, edge]))

  let addedNodes = 0
  let removedNodes = 0
  for (const id of afterNodes.keys()) if (!beforeNodes.has(id)) addedNodes += 1
  for (const id of beforeNodes.keys()) if (!afterNodes.has(id)) removedNodes += 1
  let addedEdges = 0
  let removedEdges = 0
  let changedEdges = 0
  for (const [id, edge] of afterEdges) {
    const previous = beforeEdges.get(id)
    if (previous === undefined) addedEdges += 1
    else if (previous !== edge && previous.data !== edge.data) changedEdges += 1
  }
  for (const id of beforeEdges.keys()) if (!afterEdges.has(id)) removedEdges += 1

  let moved = 0
  let resized = 0
  let edited = 0
  let regrouped = 0
  let collapsedNow = 0
  let expandedNow = 0
  for (const [id, node] of afterNodes) {
    const previous = beforeNodes.get(id)
    if (previous === undefined || previous === node) continue
    if (previous.parentId !== node.parentId) regrouped += 1
    if (previous.width !== node.width || previous.height !== node.height) resized += 1
    if (previous.position.x !== node.position.x || previous.position.y !== node.position.y) moved += 1
    if (previous.data !== node.data) edited += 1
    if (node.type === 'group' && previous.type === 'group') {
      const was = previous.data.collapsed === true
      const is = node.data.collapsed === true
      if (!was && is) collapsedNow += 1
      else if (was && !is) expandedNow += 1
    }
  }

  if (removedNodes > 0) return tn(removedNodes, 'Deleted a card', 'Deleted {count} cards')
  if (addedNodes === 1 && addedEdges === 1) return t('Added a connected card')
  if (addedNodes > 0) return tn(addedNodes, 'Added a card', 'Added {count} cards')
  if (addedEdges > 0) return tn(addedEdges, 'Connected two cards', 'Added {count} connections')
  if (removedEdges > 0) return tn(removedEdges, 'Removed a connection', 'Removed {count} connections')
  if (changedEdges > 0) return t('Changed a connection')
  if (collapsedNow > 0 && expandedNow === 0) return tn(collapsedNow, 'Collapsed a group', 'Collapsed {count} groups')
  if (expandedNow > 0 && collapsedNow === 0) return tn(expandedNow, 'Expanded a group', 'Expanded {count} groups')
  if (collapsedNow > 0 && expandedNow > 0) return t('Collapsed and expanded groups')
  if (edited > 0 && moved === 0 && resized === 0) return tn(edited, 'Edited a card', 'Edited {count} cards')
  if (regrouped > 0) return t('Changed group membership')
  if (resized > 0 && moved === 0) return tn(resized, 'Resized a card', 'Resized {count} cards')
  if (moved > 0) return tn(moved, 'Moved a card', 'Moved {count} cards')
  return t('Changed the canvas')
}
